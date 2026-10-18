import { z } from 'zod';
import { env, isAiTaggingEnabled } from '../env.js';
import type { Prisma } from '../generated/prisma/client.js';
import { compatibleDirections } from '../services/tagging.js';
import type { CategorizeInput, Categorizer } from './types.js';

const TIMEOUT_MS = 20_000;
const EXAMPLE_RULES = 30;
/** The model answers this slug when it is not confident. */
const UNSURE = 'none';

/** A failure worth retrying later (rate limit, provider outage, timeout). BullMQ retries the job. */
export class AiTransientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiTransientError';
  }
}

export interface GuessResult {
  model: string;
  /** merchantKey -> categoryId, or null when the model was unsure. Keys it skipped are absent. */
  guesses: Map<string, string | null>;
}

const SYSTEM_PROMPT = `You categorise payments from an Indian personal expense tracker.
Each vendor has a merchant name as printed on a bank alert, a UPI VPA or account hint, and a
direction (DEBIT = money out, CREDIT = money in). Pick the single best category slug from the
list for each vendor. Only use a category whose directions allow the vendor's direction.
Prefer a subcategory (group/sub) over its group when one clearly fits. Person-to-person
transfers to an individual's name with no other signal are usually not guessable: answer "${UNSURE}".
Answer "${UNSURE}" whenever you are not confident. Never invent slugs.`;

const answerSchema = z.object({
  results: z.array(z.object({ i: z.number().int(), slug: z.string() })),
});

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  kind: string;
  directions: string;
  parentName: string | null;
}

async function loadCategories(
  userId: string,
  db: Prisma.TransactionClient,
): Promise<CategoryRow[]> {
  const rows = await db.category.findMany({
    where: { archivedAt: null, OR: [{ userId: null }, { userId }] },
    select: {
      id: true,
      slug: true,
      name: true,
      kind: true,
      directions: true,
      parent: { select: { name: true } },
    },
    orderBy: { slug: 'asc' },
  });
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    kind: r.kind,
    directions: r.directions,
    parentName: r.parent?.name ?? null,
  }));
}

/**
 * Asks the configured OpenAI-compatible model for a category per vendor. Only the merchant,
 * the (already redacted) VPA and the direction are sent: never amounts, dates or accounts.
 * Returns null when the answer is unusable (bad JSON, refusal), so nothing gets cached.
 * Throws AiTransientError for 429, 5xx, network errors and timeouts.
 */
export async function guessCategories(
  userId: string,
  items: readonly CategorizeInput[],
  db: Prisma.TransactionClient,
): Promise<GuessResult | null> {
  if (!isAiTaggingEnabled || items.length === 0) return { model: env.AI_MODEL, guesses: new Map() };

  const categories = await loadCategories(userId, db);
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const rules = await db.vendorRule.findMany({
    where: { userId, category: { archivedAt: null } },
    select: { merchantKey: true, category: { select: { slug: true } } },
    orderBy: { updatedAt: 'desc' },
    take: EXAMPLE_RULES,
  });

  const categoryList = categories
    .map(
      (c) =>
        `${c.slug} | ${c.parentName ? `${c.parentName} > ${c.name}` : c.name} | ${c.kind} | ${c.directions}`,
    )
    .join('\n');
  const examples = rules.map((r) => `${r.merchantKey} -> ${r.category.slug}`).join('\n');
  const vendors = items.map((item, i) => ({
    i,
    merchant: item.merchant,
    vpa: item.vpa,
    direction: item.direction,
  }));

  const body = {
    model: env.AI_MODEL,
    temperature: 0,
    max_tokens: 40 * items.length + 200,
    messages: [
      {
        role: 'system',
        content: `${SYSTEM_PROMPT}\n\nCategories (slug | name | kind | directions):\n${categoryList}`,
      },
      {
        role: 'user',
        content: `${examples ? `How this user tagged other vendors:\n${examples}\n\n` : ''}Vendors:\n${JSON.stringify(vendors)}`,
      },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'categories',
        schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  i: { type: 'integer' },
                  slug: { type: 'string', enum: [...bySlug.keys(), UNSURE] },
                },
                required: ['i', 'slug'],
              },
            },
          },
          required: ['results'],
        },
      },
    },
  };

  let res: Response;
  try {
    res = await fetch(new URL('chat/completions', withSlash(env.AI_BASE_URL)), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.AI_API_KEY}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new AiTransientError(`AI request failed: ${err instanceof Error ? err.name : 'error'}`);
  }
  if (res.status === 429 || res.status >= 500) {
    throw new AiTransientError(`AI provider returned ${res.status}.`);
  }
  if (!res.ok) {
    console.warn(`[ai] provider returned ${res.status} for ${items.length} vendors`);
    return null;
  }

  const json = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  } | null;
  const content = json?.choices?.[0]?.message?.content;
  const parsed = content ? answerSchema.safeParse(safeJson(content)) : null;
  if (!parsed?.success) {
    console.warn(`[ai] unusable answer for ${items.length} vendors`);
    return null;
  }
  if (json?.usage) {
    console.log(
      `[ai] ${items.length} vendors, ${json.usage.prompt_tokens ?? 0} in / ${json.usage.completion_tokens ?? 0} out tokens`,
    );
  }

  const guesses = new Map<string, string | null>();
  for (const { i, slug } of parsed.data.results) {
    const item = items[i];
    if (!item) continue;
    const category = bySlug.get(slug);
    // A category the payment's direction cannot use counts as unsure, so a credit never
    // lands in an expense category and a debit never gets Income.
    const allowed =
      category &&
      compatibleDirections(item.direction).includes(
        category.directions as 'DEBIT' | 'CREDIT' | 'BOTH',
      );
    guesses.set(item.merchantKey, allowed ? category.id : null);
  }
  return { model: env.AI_MODEL, guesses };
}

function withSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The Categorizer view of guessCategories: confident guesses only. */
export const llmCategorizer: Categorizer = {
  async categorize(userId, items, db) {
    const result = await guessCategories(userId, items, db);
    const out = new Map<string, string>();
    for (const [key, id] of result?.guesses ?? []) if (id) out.set(key, id);
    return out;
  },
};

import type { Job } from 'bullmq';
import { guessCategories } from '../categorizer/llm-categorizer.js';
import type { CategorizeInput } from '../categorizer/types.js';
import { env } from '../env.js';
import { prisma } from '../lib/prisma.js';
import { compatibleDirections } from '../services/tagging.js';
import type { AiTagData, AiTagProgress, AiTagResult } from './ai-queue.js';

const CHUNK = 50;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * ai-tag-user: guesses a category for every vendor that still has untagged payments, no
 * VendorRule and no cached guess. One model call per 50 vendors; every answer (including
 * "unsure") is cached in AiVendorGuess, so a vendor is sent at most once. Only payments that
 * are still untagged are touched, so hand tags and rule tags always win. A retry resumes
 * where it stopped, because vendors guessed in an earlier attempt are skipped.
 */
export async function runAiTagging(job: Job<AiTagData>): Promise<AiTagResult> {
  const { userId } = job.data;

  // One row per vendor and direction, newest first. A vendor seen in both directions is
  // sent once, with its newest direction; the per-row direction check below still applies.
  const rows = await prisma.$queryRaw<
    { merchantKey: string; merchant: string; vpa: string; direction: 'DEBIT' | 'CREDIT' }[]
  >`
    SELECT DISTINCT ON (t."merchantKey") t."merchantKey", t."merchant", t."vpa", t."direction"
    FROM "Transaction" t
    WHERE t."userId" = ${userId}
      AND t."taggedBy" IS NULL AND t."categoryId" IS NULL
      AND NOT EXISTS (SELECT 1 FROM "VendorRule" r
                      WHERE r."userId" = t."userId" AND r."merchantKey" = t."merchantKey")
      AND NOT EXISTS (SELECT 1 FROM "AiVendorGuess" g
                      WHERE g."userId" = t."userId" AND g."merchantKey" = t."merchantKey")
    ORDER BY t."merchantKey", t."txnDate" DESC
  `;
  const items: CategorizeInput[] = rows.map((r) => ({ ...r }));
  const progress: AiTagProgress = { total: items.length, processed: 0, tagged: 0 };
  await job.updateProgress({ ...progress });

  for (let i = 0; i < items.length; i += CHUNK) {
    // Stay under AI_RPM: the free tier rejects bursts.
    if (i > 0) await sleep(Math.ceil(60_000 / env.AI_RPM));
    const chunk = items.slice(i, i + CHUNK);
    const result = await guessCategories(userId, chunk, prisma);
    progress.processed += chunk.length;
    if (!result) {
      // Unusable answer: nothing cached, so these vendors are retried on the next run.
      await job.updateProgress({ ...progress });
      continue;
    }

    await prisma.aiVendorGuess.createMany({
      data: [...result.guesses].map(([merchantKey, categoryId]) => ({
        userId,
        merchantKey,
        categoryId,
        model: result.model,
      })),
      skipDuplicates: true,
    });

    const ids = [...new Set([...result.guesses.values()].filter((id): id is string => !!id))];
    const directionsById = new Map(
      (
        await prisma.category.findMany({
          where: { id: { in: ids } },
          select: { id: true, directions: true },
        })
      ).map((c) => [c.id, c.directions]),
    );
    for (const [merchantKey, categoryId] of result.guesses) {
      const directions = categoryId ? directionsById.get(categoryId) : undefined;
      if (!categoryId || !directions) continue;
      const allowed = (['DEBIT', 'CREDIT'] as const).filter((d) =>
        compatibleDirections(d).includes(directions),
      );
      const updated = await prisma.transaction.updateMany({
        where: {
          userId,
          merchantKey,
          taggedBy: null,
          categoryId: null,
          direction: { in: allowed },
        },
        data: { categoryId, taggedBy: 'AI' },
      });
      progress.tagged += updated.count;
    }
    await job.updateProgress({ ...progress });
  }

  return { vendors: progress.total, tagged: progress.tagged };
}

import { Router } from 'express';
import { z } from 'zod';
import { slugify } from '../data/categories.js';
import { HttpError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { currentUser } from '../middleware/auth.js';
import { categoryNode, categoryTreeFor } from '../services/ledger.js';

export const categoriesRouter = Router();

const listQuery = z.object({ direction: z.enum(['DEBIT', 'CREDIT']).optional() });

/** The tree: system categories plus this user's own, with how often each is used. */
categoriesRouter.get('/', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { direction } = listQuery.parse(req.query);
  res.json(await categoryTreeFor(userId, direction));
});

const nameField = z
  .string()
  .trim()
  .min(1, 'Give the category a name.')
  .max(40, 'Keep category names under 40 characters.')
  .transform((s) => s.replace(/\s+/g, ' '));
const iconField = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Pick an icon from the list.')
  .max(40);
const keywordsField = z
  .array(z.string().trim().toLowerCase().min(1).max(30))
  .max(10, 'Use at most 10 keywords.');

const createBody = z.object({
  name: nameField,
  parentId: z.string().min(1).max(64).nullish(),
  icon: iconField,
  keywords: keywordsField.optional(),
});

/** Case-insensitive duplicate check among a parent's visible children (system and the user's own). */
async function assertNameFree(
  userId: string,
  parentId: string | null,
  name: string,
  exceptId?: string,
): Promise<void> {
  const clash = await prisma.category.findFirst({
    where: {
      parentId,
      archivedAt: null,
      name: { equals: name, mode: 'insensitive' },
      OR: [{ userId: null }, { userId }],
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { name: true },
  });
  if (clash) {
    throw new HttpError(
      409,
      parentId === null
        ? `There is already a category called ${clash.name}. Use it, or pick another name.`
        : `That group already has ${clash.name}. Use it, or pick another name.`,
      'category_exists',
    );
  }
}

categoriesRouter.post('/', async (req, res) => {
  const { id: userId } = currentUser(req);
  const body = createBody.parse(req.body);

  const parent = body.parentId
    ? await prisma.category.findFirst({
        where: { id: body.parentId, archivedAt: null, OR: [{ userId: null }, { userId }] },
      })
    : null;
  if (body.parentId && !parent) throw notFound('That group does not exist.');
  if (parent?.parentId) {
    throw new HttpError(
      400,
      'Categories go two levels deep. Pick a group, not a subcategory.',
      'too_deep',
    );
  }
  await assertNameFree(userId, parent?.id ?? null, body.name);

  const base = parent ? `${parent.slug}/${slugify(body.name)}` : slugify(body.name) || 'custom';
  const taken = new Set(
    (
      await prisma.category.findMany({
        where: { userId, slug: { startsWith: base } },
        select: { slug: true },
      })
    ).map((c) => c.slug),
  );
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;

  const last = await prisma.category.aggregate({
    where: { userId },
    _max: { sortOrder: true },
  });

  const created = await prisma.category.create({
    data: {
      userId,
      parentId: parent?.id ?? null,
      slug,
      name: body.name,
      icon: body.icon,
      keywords: body.keywords ?? [],
      // A subcategory inherits its group's meaning. A new top-level category is an expense.
      kind: parent?.kind ?? 'EXPENSE',
      directions: parent?.directions ?? 'BOTH',
      sortOrder: Math.max(100000, last._max.sortOrder ?? 0) + 1,
      isSystem: false,
    },
  });
  res.status(201).json({ category: categoryNode(created, new Map()) });
});

const patchBody = z
  .object({
    name: nameField.optional(),
    icon: iconField.optional(),
    keywords: keywordsField.optional(),
    archived: z.boolean().optional(),
  })
  .refine((b) => Object.keys(b).length > 0, 'Send something to change.');

categoriesRouter.patch('/:id', async (req, res) => {
  const { id: userId } = currentUser(req);
  const { id } = z.object({ id: z.string().min(1).max(64) }).parse(req.params);
  const body = patchBody.parse(req.body);

  const existing = await prisma.category.findFirst({
    where: { id, OR: [{ userId: null }, { userId }] },
  });
  if (!existing) throw notFound('That category does not exist.');
  if (existing.isSystem || existing.userId === null) {
    throw new HttpError(
      403,
      'Built-in categories cannot be changed. Create your own instead.',
      'system_category',
    );
  }
  if (body.name && body.name.toLowerCase() !== existing.name.toLowerCase()) {
    await assertNameFree(userId, existing.parentId, body.name, existing.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const archivedAt = body.archived === undefined ? undefined : body.archived ? new Date() : null;
    if (archivedAt !== undefined && existing.parentId === null) {
      // A group takes its subcategories with it, in both directions.
      await tx.category.updateMany({ where: { parentId: existing.id }, data: { archivedAt } });
    }
    return tx.category.update({
      where: { id: existing.id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.icon ? { icon: body.icon } : {}),
        ...(body.keywords ? { keywords: body.keywords } : {}),
        ...(archivedAt !== undefined ? { archivedAt } : {}),
      },
    });
  });
  res.json({ category: categoryNode(updated, new Map()) });
});

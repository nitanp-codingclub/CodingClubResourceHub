import type { Prisma } from "@prisma/client";

/**
 * Resolve tag IDs inside a transaction without concurrent upsert P2002 races
 * or multi-row 40P01 deadlocks caused by inconsistent lock ordering.
 */
export async function resolveTagIds(
  tx: Prisma.TransactionClient,
  tagNames: string[],
): Promise<string[]> {
  if (tagNames.length === 0) return [];

  const sortedTagNames = Array.from(
    new Set(tagNames.map((name) => name.trim().toLowerCase()).filter(Boolean)),
  ).sort();

  if (sortedTagNames.length === 0) return [];

  await tx.tags.createMany({
    data: sortedTagNames.map((name) => ({ name })),
    skipDuplicates: true,
  });

  const rows = await tx.tags.findMany({
    where: { name: { in: sortedTagNames } },
    select: { tag_id: true },
    orderBy: { name: "asc" },
  });

  return rows.map((row) => row.tag_id);
}

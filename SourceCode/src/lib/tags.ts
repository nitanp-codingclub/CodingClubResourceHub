import type { Prisma } from "@prisma/client";

/** Resolve tag IDs inside a transaction without concurrent upsert P2002 races. */
export async function resolveTagIds(
  tx: Prisma.TransactionClient,
  tagNames: string[],
): Promise<string[]> {
  if (tagNames.length === 0) return [];

  await tx.tags.createMany({
    data: tagNames.map((name) => ({ name })),
    skipDuplicates: true,
  });

  const rows = await tx.tags.findMany({
    where: { name: { in: tagNames } },
    select: { tag_id: true },
  });

  return rows.map((row) => row.tag_id);
}

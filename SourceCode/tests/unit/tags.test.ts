import { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import {
  db,
  isDeadlockOrWriteConflict,
  runTransactionWithRetry,
} from "@/lib/db";
import { resolveTagIds } from "@/lib/tags";

describe("M-03: resolveTagIds canonical ordering and deadlock retry", () => {
  it("normalizes, deduplicates, and sorts tags lexicographically before createMany", async () => {
    const createMany = vi.fn(async () => ({ count: 3 }));
    const findMany = vi.fn(async () => [
      { tag_id: "id-algo" },
      { tag_id: "id-dsa" },
      { tag_id: "id-react" },
    ]);

    const fakeTx = {
      tags: { createMany, findMany },
    } as unknown as Prisma.TransactionClient;

    const tagIds = await resolveTagIds(fakeTx, [
      "React",
      "algorithms",
      "DSA",
      "  react ",
      "",
    ]);

    expect(createMany).toHaveBeenCalledWith({
      data: [{ name: "algorithms" }, { name: "dsa" }, { name: "react" }],
      skipDuplicates: true,
    });
    expect(findMany).toHaveBeenCalledWith({
      where: { name: { in: ["algorithms", "dsa", "react"] } },
      select: { tag_id: true },
      orderBy: { name: "asc" },
    });
    expect(tagIds).toEqual(["id-algo", "id-dsa", "id-react"]);
  });

  it("identifies retryable deadlock errors without misclassifying FK errors", () => {
    const deadlockP2034 = new Prisma.PrismaClientKnownRequestError(
      "Transaction failed due to a write conflict or a deadlock.",
      { code: "P2034", clientVersion: "6.12.0" },
    );
    const deadlockPg40P01 = Object.assign(new Error("deadlock detected"), {
      code: "40P01",
    });
    const fkError = new Prisma.PrismaClientKnownRequestError(
      "Foreign key constraint failed.",
      { code: "P2003", clientVersion: "6.12.0" },
    );

    expect(isDeadlockOrWriteConflict(deadlockP2034)).toBe(true);
    expect(isDeadlockOrWriteConflict(deadlockPg40P01)).toBe(true);
    expect(isDeadlockOrWriteConflict(fkError)).toBe(false);
  });

  it("retries transient deadlock errors and fails immediately on non-retryable errors", async () => {
    const deadlock = new Prisma.PrismaClientKnownRequestError(
      "Deadlock retry test",
      { code: "P2034", clientVersion: "6.12.0" },
    );
    const txSpy = vi
      .spyOn(db, "$transaction")
      .mockRejectedValueOnce(deadlock)
      .mockResolvedValueOnce("committed" as never);

    try {
      const result = await runTransactionWithRetry(async () => "committed");
      expect(result).toBe("committed");
      expect(txSpy).toHaveBeenCalledTimes(2);
    } finally {
      txSpy.mockRestore();
    }

    const fkError = new Prisma.PrismaClientKnownRequestError("FK error", {
      code: "P2003",
      clientVersion: "6.12.0",
    });
    const fkSpy = vi.spyOn(db, "$transaction").mockRejectedValueOnce(fkError);

    try {
      await expect(
        runTransactionWithRetry(async () => "never"),
      ).rejects.toThrow("FK error");
      expect(fkSpy).toHaveBeenCalledTimes(1);
    } finally {
      fkSpy.mockRestore();
    }
  });
});

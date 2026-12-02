import { Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const db = globalForPrisma.prisma || new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

export function isDeadlockOrWriteConflict(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2034") {
      return true;
    }
    const driverCode = (error.meta as { code?: unknown } | undefined)?.code;
    if (driverCode === "40P01" || driverCode === "40001") {
      return true;
    }
  }

  if (error instanceof Error) {
    const driverCode = (error as { code?: unknown }).code;
    if (driverCode === "40P01" || driverCode === "40001") {
      return true;
    }
    if (
      error.message.includes("40P01") ||
      error.message.toLowerCase().includes("deadlock detected")
    ) {
      return true;
    }
  }

  return false;
}

export async function runTransactionWithRetry<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>,
  maxAttempts = 3,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await db.$transaction(operation);
    } catch (error) {
      if (attempt >= maxAttempts || !isDeadlockOrWriteConflict(error)) {
        throw error;
      }
      await new Promise((resolve) =>
        setTimeout(resolve, 10 * attempt + Math.floor(Math.random() * 15)),
      );
    }
  }
}

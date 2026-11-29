import { db } from "@/lib/db";

const EXPECTED_TEST_DB_NAME = "ResourceHubTestDB";

export function assertSafeTestDatabase(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set. Ensure .env.test or CI environment defines DATABASE_URL.",
    );
  }

  let dbName: string;
  try {
    const parsed = new URL(databaseUrl);
    dbName = parsed.pathname.replace(/^\//, "");
  } catch {
    throw new Error("DATABASE_URL is not a valid connection URL.");
  }

  if (dbName !== EXPECTED_TEST_DB_NAME) {
    throw new Error(
      `Refusing to run tests against database "${dbName}". Expected "${EXPECTED_TEST_DB_NAME}".`,
    );
  }

  return databaseUrl;
}

export async function resetTestDatabase(): Promise<void> {
  assertSafeTestDatabase();

  await db.$transaction([
    db.recently_viewed.deleteMany(),
    db.saved_resources.deleteMany(),
    db.resource_tags.deleteMany(),
    db.external_links.deleteMany(),
    db.resource_files.deleteMany(),
    db.resources.deleteMany(),
    db.folders.deleteMany(),
    db.tags.deleteMany(),
    db.users.deleteMany(),
  ]);
}


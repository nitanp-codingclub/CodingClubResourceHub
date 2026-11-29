import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import {
  getUploadDir,
  resolveStoredFilePath,
  saveFileLocally,
} from "@/lib/storage";
import { verifyExternalUrlsWithSafeBrowsing } from "@/lib/urlSafety";
import { authenticateAsNewUser, clearAuthenticatedUser } from "./helpers/auth";
import { assertSafeTestDatabase } from "./helpers/db";
import {
  cleanupTestUploads,
  getBaselineUploadFiles,
  listTestCreatedUploads,
} from "./helpers/disk";
import { setSafeBrowsingStub } from "./helpers/safeBrowsing";

describe("Step 1 test infrastructure setup", () => {
  it("points DATABASE_URL to ResourceHubTestDB and connects via Prisma", async () => {
    const dbUrl = assertSafeTestDatabase();
    expect(dbUrl).toContain("/ResourceHubTestDB");

    const rows = await db.$queryRaw<Array<{ current_database: string }>>`
      SELECT current_database()
    `;
    expect(rows[0]?.current_database).toBe("ResourceHubTestDB");
  });

  it("toggles auth session between unauthenticated and a DB-backed test user", async () => {
    expect(await auth()).toBeNull();

    const user = await authenticateAsNewUser({ name: "Smoke Tester" });
    const session = await auth();
    expect(session?.user?.id).toBe(user.user_id);
    expect(session?.user?.email).toBe(user.email);

    clearAuthenticatedUser();
    expect(await auth()).toBeNull();
  });

  it("stubs Google Safe Browsing offline and deterministically", async () => {
    const safeResult = await verifyExternalUrlsWithSafeBrowsing([
      "https://example.com/notes",
    ]);
    expect(safeResult).toEqual({ ok: true });

    setSafeBrowsingStub({
      matches: [
        {
          threatType: "MALWARE",
          threat: { url: "https://malware.example.test/" },
        },
      ],
    });
    const flaggedResult = await verifyExternalUrlsWithSafeBrowsing([
      "https://malware.example.test/",
    ]);
    expect(flaggedResult.ok).toBe(false);
    if (!flaggedResult.ok) {
      expect(flaggedResult.status).toBe(400);
    }
  });

  it("cleans up test-created uploads while preserving existing dev uploads", async () => {
    const baselineBefore = getBaselineUploadFiles();
    const file = new File(["hello test"], "smoke-test-upload.txt", {
      type: "text/plain",
    });

    const stored = await saveFileLocally(file);
    const fullPath = resolveStoredFilePath(stored.storageKey);
    expect(existsSync(fullPath)).toBe(true);
    expect(await listTestCreatedUploads()).toContain(stored.storageKey);

    await cleanupTestUploads();
    expect(existsSync(fullPath)).toBe(false);
    expect(await listTestCreatedUploads()).toEqual([]);

    for (const devFile of baselineBefore) {
      expect(existsSync(path.join(getUploadDir(), devFile))).toBe(true);
    }
  });
});

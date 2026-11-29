import { afterAll, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { db } from "@/lib/db";
import { clearAuthenticatedUser, mockAuth } from "./helpers/auth";
import { assertSafeTestDatabase, resetTestDatabase } from "./helpers/db";
import { cleanupTestUploads, snapshotExistingUploads } from "./helpers/disk";
import {
  installSafeBrowsingStub,
  resetSafeBrowsingStub,
  restoreFetch,
} from "./helpers/safeBrowsing";

vi.mock("@/auth", () => ({
  auth: mockAuth,
}));

beforeAll(async () => {
  assertSafeTestDatabase();
  await db.$connect();
  await snapshotExistingUploads();
  installSafeBrowsingStub();
});

beforeEach(() => {
  clearAuthenticatedUser();
  resetSafeBrowsingStub();
  const rateLimitGlobal = globalThis as {
    rateLimitStore?: Map<string, unknown>;
  };
  rateLimitGlobal.rateLimitStore?.clear();
});

afterEach(async () => {
  await cleanupTestUploads();
  await resetTestDatabase();
});

afterAll(async () => {
  restoreFetch();
  await db.$disconnect();
});


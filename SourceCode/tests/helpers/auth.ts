import crypto from "node:crypto";
import { vi } from "vitest";
import { db } from "@/lib/db";

export type TestSessionUser = {
  id: string;
  email: string;
  name: string;
  image?: string | null;
};

export type TestSession = {
  user: TestSessionUser;
  expires: string;
};

export type CreatedTestUser = {
  user_id: string;
  roll_number: string | null;
  name: string;
  email: string;
  oauth_provider: string | null;
  avatar_url: string | null;
};

export const mockAuth = vi.fn<() => Promise<TestSession | null>>(
  async () => null,
);

export function setAuthenticatedUser(user: TestSessionUser): TestSession {
  const session: TestSession = {
    user,
    expires: new Date(Date.now() + 3_600_000).toISOString(),
  };
  mockAuth.mockResolvedValue(session);
  return session;
}

export function clearAuthenticatedUser(): void {
  mockAuth.mockResolvedValue(null);
}

export async function createTestUser(overrides?: {
  email?: string;
  name?: string;
  rollNumber?: string;
  avatarUrl?: string | null;
}): Promise<CreatedTestUser> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const rollNumber = overrides?.rollNumber ?? `24cs${suffix}`;
  const email = (
    overrides?.email ?? `${rollNumber}@student.nitandhra.ac.in`
  ).toLowerCase();

  return db.users.create({
    data: {
      roll_number: rollNumber,
      name: overrides?.name ?? `Test User ${suffix}`,
      email,
      oauth_provider: "google",
      avatar_url: overrides?.avatarUrl ?? null,
    },
  });
}

export function authenticateAsUser(user: {
  user_id: string;
  email: string;
  name: string;
  avatar_url?: string | null;
}): TestSession {
  return setAuthenticatedUser({
    id: user.user_id,
    email: user.email,
    name: user.name,
    image: user.avatar_url ?? null,
  });
}

export async function authenticateAsNewUser(overrides?: {
  email?: string;
  name?: string;
  rollNumber?: string;
  avatarUrl?: string | null;
}): Promise<CreatedTestUser> {
  const user = await createTestUser(overrides);
  authenticateAsUser(user);
  return user;
}


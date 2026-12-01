import { describe, expect, it, vi } from "vitest";

vi.unmock("@/auth");
vi.mock("next-auth", () => ({
  default: () => ({
    handlers: {},
    signIn: vi.fn(),
    signOut: vi.fn(),
    auth: vi.fn(),
  }),
}));
vi.mock("next-auth/providers/google", () => ({
  default: () => ({}),
}));

describe("B-04: student.nitandhra.ac.in email domain restriction", () => {
  it("accepts valid @student.nitandhra.ac.in emails case-insensitively", async () => {
    const { parseAllowedEmail } = await import("@/auth");

    expect(parseAllowedEmail("24cs001@student.nitandhra.ac.in")).toEqual({
      email: "24cs001@student.nitandhra.ac.in",
      rollNumber: "24cs001",
    });

    expect(parseAllowedEmail("  24CS001@STUDENT.NITANDHRA.AC.IN  ")).toEqual({
      email: "24cs001@student.nitandhra.ac.in",
      rollNumber: "24cs001",
    });
  });

  it.each([
    "faculty@nitandhra.ac.in",
    "user@sub.student.nitandhra.ac.in",
    "user@gmail.com",
    "@student.nitandhra.ac.in",
    "a@b@student.nitandhra.ac.in",
    "",
    null,
  ])("rejects disallowed or malformed email %j", async (email) => {
    const { parseAllowedEmail } = await import("@/auth");
    expect(parseAllowedEmail(email)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { POST as verifyLink } from "@/app/api/verify-link/route";
import { MAX_URL_LENGTH } from "@/lib/uploadRules";
import { authenticateAsNewUser, clearAuthenticatedUser } from "../helpers/auth";
import { setSafeBrowsingStub } from "../helpers/safeBrowsing";

describe("M-02: POST /api/verify-link", () => {
  it("returns 401 when unauthenticated", async () => {
    clearAuthenticatedUser();

    const response = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://example.com" }),
      }),
    );

    expect(response.status).toBe(401);
  });

  it("returns 400 for empty, non-HTTP(S), or oversized URLs", async () => {
    await authenticateAsNewUser();

    const emptyRes = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "   " }),
      }),
    );
    expect(emptyRes.status).toBe(400);

    const jsRes = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "javascript:alert(1)" }),
      }),
    );
    expect(jsRes.status).toBe(400);

    const oversizedUrl = `https://example.com/${"a".repeat(MAX_URL_LENGTH)}`;
    const oversizedRes = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: oversizedUrl }),
      }),
    );
    expect(oversizedRes.status).toBe(400);
    const oversizedBody = (await oversizedRes.json()) as { error?: string };
    expect(oversizedBody.error).toContain(String(MAX_URL_LENGTH));
  });

  it("returns Safe Browsing verification results for valid URLs", async () => {
    await authenticateAsNewUser();
    setSafeBrowsingStub({ status: 200, matches: [] });

    const safeRes = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://example.com/docs" }),
      }),
    );

    expect(safeRes.status).toBe(200);
    expect(await safeRes.json()).toMatchObject({
      verified: true,
      safe: true,
    });

    setSafeBrowsingStub({
      status: 200,
      matches: [
        {
          threatType: "MALWARE",
          threat: { url: "https://malware.example.test/" },
        },
      ],
    });

    const unsafeRes = await verifyLink(
      new Request("http://localhost:3000/api/verify-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: "https://malware.example.test/" }),
      }),
    );

    expect(unsafeRes.status).toBe(200);
    expect(await unsafeRes.json()).toMatchObject({
      verified: true,
      safe: false,
    });
  });
});

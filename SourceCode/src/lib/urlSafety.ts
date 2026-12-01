const SAFE_BROWSING_TIMEOUT_MS = 5_000;

export type ServerUrlCheckResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export type DetailedUrlCheckResult =
  | {
      ok: true;
      verificationStatus: "safe" | "unverified";
      verifiedAt: Date | null;
    }
  | {
      ok: false;
      status: number;
      verified: boolean;
      outage?: boolean;
      error: string;
    };

export async function verifyExternalUrlsDetailed(
  urls: string[],
  options: { allowUnverifiedOnOutage?: boolean } = {},
): Promise<DetailedUrlCheckResult> {
  const { allowUnverifiedOnOutage = false } = options;

  if (urls.length === 0) {
    return {
      ok: true,
      verificationStatus: "safe",
      verifiedAt: new Date(),
    };
  }

  const apiKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      verified: false,
      error: "Google Safe Browsing API key is not configured.",
    };
  }

  const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`;

  const handleOutage = (status: number): DetailedUrlCheckResult => {
    if (allowUnverifiedOnOutage) {
      return {
        ok: true,
        verificationStatus: "unverified",
        verifiedAt: null,
      };
    }
    return {
      ok: false,
      status,
      verified: false,
      outage: true,
      error: "Unable to verify external links with Google Safe Browsing.",
    };
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(SAFE_BROWSING_TIMEOUT_MS),
      body: JSON.stringify({
        client: {
          clientId: "coding-club-resource-hub",
          clientVersion: "1.0.0",
        },
        threatInfo: {
          threatTypes: [
            "MALWARE",
            "SOCIAL_ENGINEERING",
            "UNWANTED_SOFTWARE",
            "POTENTIALLY_HARMFUL_APPLICATION",
          ],
          platformTypes: ["ANY_PLATFORM"],
          threatEntryTypes: ["URL"],
          threatEntries: urls.map((url) => ({ url })),
        },
      }),
    });

    if (!response.ok) {
      console.error(
        "Google Safe Browsing returned non-OK status:",
        response.status,
      );
      if (response.status === 429 || response.status >= 500) {
        return handleOutage(502);
      }
      return {
        ok: false,
        status: 502,
        verified: false,
        error: "Unable to verify external links with Google Safe Browsing.",
      };
    }

    const data = await response.json();
    if (Array.isArray(data.matches) && data.matches.length > 0) {
      return {
        ok: false,
        status: 400,
        verified: true,
        error:
          "One or more links are flagged as unsafe by Google Safe Browsing.",
      };
    }

    return {
      ok: true,
      verificationStatus: "safe",
      verifiedAt: new Date(),
    };
  } catch (error) {
    console.error("Server Safe Browsing verification error:", error);
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return handleOutage(isTimeout ? 504 : 502);
  }
}

export async function verifyExternalUrlsWithSafeBrowsing(
  urls: string[],
): Promise<ServerUrlCheckResult> {
  const result = await verifyExternalUrlsDetailed(urls, {
    allowUnverifiedOnOutage: false,
  });
  if (result.ok) {
    return { ok: true };
  }
  return { ok: false, status: result.status, error: result.error };
}

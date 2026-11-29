export type ServerUrlCheckResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

export async function verifyExternalUrlsWithSafeBrowsing(
  urls: string[],
): Promise<ServerUrlCheckResult> {
  if (urls.length === 0) {
    return { ok: true };
  }

  const apiKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      error: "Google Safe Browsing API key is not configured.",
    };
  }

  const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
      return {
        ok: false,
        status: 502,
        error: "Unable to verify external links with Google Safe Browsing.",
      };
    }

    const data = await response.json();
    if (Array.isArray(data.matches) && data.matches.length > 0) {
      return {
        ok: false,
        status: 400,
        error:
          "One or more links are flagged as unsafe by Google Safe Browsing.",
      };
    }

    return { ok: true };
  } catch (error) {
    console.error("Server Safe Browsing verification error:", error);
    return {
      ok: false,
      status: 502,
      error: "Unable to verify external links with Google Safe Browsing.",
    };
  }
}

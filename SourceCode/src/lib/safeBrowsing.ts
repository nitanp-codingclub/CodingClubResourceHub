export type VerifyLinkResult = {
  safe: boolean;
  message?: string;
  error?: string;
};

export async function verifyLinkWithSafeBrowsing(
  url: string,
): Promise<VerifyLinkResult> {
  const trimmed = url.trim();
  if (!trimmed) {
    return {
      safe: false,
      error: "Please enter a URL to verify.",
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        safe: false,
        error: "Only HTTP and HTTPS URLs can be verified.",
      };
    }
  } catch {
    return {
      safe: false,
      error: "Enter a full valid URL, e.g. https://example.com",
    };
  }

  // 1. Try server-side API route
  try {
    const response = await fetch("/api/verify-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: trimmed }),
    });

    if (response.ok) {
      const data = await response.json();
      if (data.safe) {
        return {
          safe: true,
          message: data.message || "URL verified as safe.",
        };
      }
      return {
        safe: false,
        error:
          data.error ||
          "This URL is flagged as unsafe by Google Safe Browsing.",
      };
    }

    // If server returned a 4xx error (e.g. invalid format)
    if (response.status >= 400 && response.status < 500) {
      const data = await response.json().catch(() => null);
      return {
        safe: false,
        error: data?.error || "Invalid URL. Please check the URL and try again.",
      };
    }
  } catch {
    // Network failure to local endpoint; fallback to direct API call below
  }

  // 2. Direct client fallback using Google Safe Browsing API if NEXT_PUBLIC key is present
  try {
    const apiKey =
      process.env.NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY ||
      process.env.GOOGLE_SAFE_BROWSING_API_KEY;

    if (!apiKey) {
      return {
        safe: false,
        error: "Unable to verify URL. Please try again later.",
      };
    }

    const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`;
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
          threatEntries: [{ url: trimmed }],
        },
      }),
    });

    if (!response.ok) {
      return {
        safe: false,
        error: "Unable to verify URL. Please check the link and try again.",
      };
    }

    const data = await response.json();
    if (data.matches && Array.isArray(data.matches) && data.matches.length > 0) {
      return {
        safe: false,
        error: "This URL is flagged as unsafe by Google Safe Browsing.",
      };
    }

    return {
      safe: true,
      message: "URL verified as safe.",
    };
  } catch {
    return {
      safe: false,
      error: "Unable to verify URL. Please check your network and try again.",
    };
  }
}

export type VerifyLinkResult = {
  safe: boolean;
  outage?: boolean;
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
        error:
          data?.error || "Invalid URL. Please check the URL and try again.",
      };
    }

    const data = await response.json().catch(() => null);
    if (data?.outage) {
      return {
        safe: false,
        outage: true,
        error:
          data?.error ||
          "Safe Browsing is temporarily unavailable. You can still attach this link as unverified.",
      };
    }

    return {
      safe: false,
      error: "Unable to verify URL. Please try again later.",
    };
  } catch {
    return {
      safe: false,
      error: "Unable to verify URL. Please check your network and try again.",
    };
  }
}

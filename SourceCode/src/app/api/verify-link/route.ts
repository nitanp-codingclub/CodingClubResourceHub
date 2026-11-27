import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { verifyLinkBodySchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json(
        { verified: false, safe: false, error: "Unauthorized" },
        { status: 401 },
      );
    }

    const rate = checkRateLimit(`verify-link:${userId}`, 20, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const body = await request.json().catch(() => null);
    const parsedBody = verifyLinkBodySchema.safeParse(body);

    if (!parsedBody.success) {
      return NextResponse.json(
        {
          verified: false,
          safe: false,
          error: "Please enter a URL to verify.",
        },
        { status: 400 },
      );
    }

    const rawUrl = parsedBody.data.url;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        return NextResponse.json(
          {
            verified: false,
            safe: false,
            error: "Only HTTP and HTTPS URLs are supported.",
          },
          { status: 400 },
        );
      }
    } catch {
      return NextResponse.json(
        {
          verified: false,
          safe: false,
          error: "Invalid URL format. Please provide a complete URL.",
        },
        { status: 400 },
      );
    }

    const apiKey = process.env.GOOGLE_SAFE_BROWSING_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          verified: false,
          safe: false,
          error: "Google Safe Browsing API key is not configured.",
        },
        { status: 500 },
      );
    }

    const endpoint = `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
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
          threatEntries: [{ url: parsedUrl.href }],
        },
      }),
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      console.error("Google Safe Browsing verification failed:", errorPayload);
      return NextResponse.json(
        {
          verified: false,
          safe: false,
          error:
            "Unable to verify URL with Google Safe Browsing. Please try again.",
        },
        { status: 502 },
      );
    }

    const result = await response.json();

    if (
      result.matches &&
      Array.isArray(result.matches) &&
      result.matches.length > 0
    ) {
      return NextResponse.json({
        verified: true,
        safe: false,
        error: "This URL has been flagged as unsafe by Google Safe Browsing.",
      });
    }

    return NextResponse.json({
      verified: true,
      safe: true,
      url: parsedUrl.href,
      message: "URL verified as safe.",
    });
  } catch (error) {
    console.error("Unexpected error verifying URL:", error);
    return NextResponse.json(
      {
        verified: false,
        safe: false,
        error: "An unexpected error occurred while verifying the URL.",
      },
      { status: 500 },
    );
  }
}

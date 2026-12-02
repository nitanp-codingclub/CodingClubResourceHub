import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { verifyExternalUrlsDetailed } from "@/lib/urlSafety";
import { MAX_URL_LENGTH, verifyLinkBodySchema } from "@/lib/validation";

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
      const tooLongIssue = parsedBody.error.issues.find(
        (issue) => issue.code === "too_big",
      );
      return NextResponse.json(
        {
          verified: false,
          safe: false,
          error: tooLongIssue
            ? tooLongIssue.message
            : "Please enter a URL to verify.",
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
      if (parsedUrl.href.length > MAX_URL_LENGTH) {
        return NextResponse.json(
          {
            verified: false,
            safe: false,
            error: `URL must be at most ${MAX_URL_LENGTH} characters.`,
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

    const result = await verifyExternalUrlsDetailed([parsedUrl.href], {
      allowUnverifiedOnOutage: false,
    });

    if (!result.ok) {
      if (result.verified) {
        return NextResponse.json({
          verified: true,
          safe: false,
          error: "This URL has been flagged as unsafe by Google Safe Browsing.",
        });
      }

      return NextResponse.json(
        {
          verified: false,
          safe: false,
          outage: Boolean(result.outage),
          error:
            result.status === 500
              ? result.error
              : "Unable to verify URL with Google Safe Browsing. Please try again.",
        },
        { status: result.status },
      );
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

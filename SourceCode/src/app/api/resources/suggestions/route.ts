import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchSearchSuggestionsFromDB } from "@/lib/queries";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { parseSuggestionsParams } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rate = checkRateLimit(`suggest:${userId}`, 120, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const parsed = parseSuggestionsParams(request);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const suggestions = await fetchSearchSuggestionsFromDB({
      kind: parsed.kind,
      query: parsed.q,
      limit: parsed.limit,
    });

    return NextResponse.json({ suggestions });
  } catch (error) {
    console.error("Failed to fetch search suggestions:", error);
    return NextResponse.json(
      { error: "Failed to fetch search suggestions." },
      { status: 500 },
    );
  }
}

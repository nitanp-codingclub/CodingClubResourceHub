import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { isValidUuid } from "@/lib/validation";

// POST /api/resources/:id/save
// Toggles the saved state of a resource for the current user.
// Body: { saved: boolean }
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (!userId) {
      return NextResponse.json(
        { error: "Unauthorised. Please sign in to save resources." },
        { status: 401 },
      );
    }

    const rate = checkRateLimit(`save:${userId}`, 60, 60_000);
    if (!rate.allowed) {
      return rateLimitResponse(rate.retryAfterSeconds);
    }

    const { id: resourceId } = await params;
    if (!isValidUuid(resourceId)) {
      return NextResponse.json(
        { error: "Invalid resource ID." },
        { status: 400 },
      );
    }
    const body = await request.json().catch(() => ({}));
    const shouldSave = body?.saved !== false; // default to saving if not specified

    if (shouldSave) {
      const resource = await db.resources.findUnique({
        where: { resource_id: resourceId },
        select: { resource_id: true },
      });
      if (!resource) {
        return NextResponse.json(
          { error: "Resource not found." },
          { status: 404 },
        );
      }

      // Insert idempotently so concurrent saves never trigger a P2002 race.
      await db.saved_resources.createMany({
        data: [
          {
            user_id: userId,
            resource_id: resourceId,
          },
        ],
        skipDuplicates: true,
      });
    } else {
      // Delete without throwing if missing, while still propagating real DB errors.
      await db.saved_resources.deleteMany({
        where: {
          user_id: userId,
          resource_id: resourceId,
        },
      });
    }

    return NextResponse.json({ success: true, saved: shouldSave });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      return NextResponse.json(
        { error: "Resource not found." },
        { status: 404 },
      );
    }
    console.error("Toggle save error:", error);
    return NextResponse.json(
      { error: "Failed to update saved state." },
      { status: 500 },
    );
  }
}

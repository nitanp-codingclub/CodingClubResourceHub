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

      // Upsert so double-saves are idempotent
      await db.saved_resources.upsert({
        where: {
          user_id_resource_id: {
            user_id: userId,
            resource_id: resourceId,
          },
        },
        update: {},
        create: {
          user_id: userId,
          resource_id: resourceId,
        },
      });
    } else {
      // Delete — ignore if record doesn't exist
      await db.saved_resources
        .delete({
          where: {
            user_id_resource_id: {
              user_id: userId,
              resource_id: resourceId,
            },
          },
        })
        .catch(() => {
          // Record may not exist; that's fine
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

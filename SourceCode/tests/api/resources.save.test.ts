import { describe, expect, it, vi } from "vitest";
import {
  DELETE as deleteResource,
  GET as getResourceById,
} from "@/app/api/resources/[id]/route";
import { POST as toggleSaveResource } from "@/app/api/resources/[id]/save/route";
import { db } from "@/lib/db";
import { authenticateAsNewUser, authenticateAsUser } from "../helpers/auth";
import { createResourceViaApi, makeTextFile } from "../helpers/resources";

describe("POST /api/resources/[id]/save", () => {
  it("saves a resource, reflects savedByCurrentUser, and handles repeated saves idempotently", async () => {
    const author = await authenticateAsNewUser({ name: "Author" });
    const resourceId = await createResourceViaApi({
      title: "React Patterns Guide",
      files: [makeTextFile("react.txt", "hooks and state\n")],
    });

    const viewer = await authenticateAsNewUser({ name: "Viewer" });

    const saveResponse = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    expect(saveResponse.status).toBe(200);
    expect(await saveResponse.json()).toEqual({ success: true, saved: true });

    // Default body / omitted `saved` also saves idempotently without duplicating rows.
    const defaultBodyResponse = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(defaultBodyResponse.status).toBe(200);
    expect(await defaultBodyResponse.json()).toEqual({
      success: true,
      saved: true,
    });

    const savedRows = await db.saved_resources.findMany({
      where: { user_id: viewer.user_id, resource_id: resourceId },
    });
    expect(savedRows).toHaveLength(1);

    const detailResponse = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(detailResponse.status).toBe(200);
    const detail = (await detailResponse.json()) as {
      savedByCurrentUser: boolean;
    };
    expect(detail.savedByCurrentUser).toBe(true);

    // Another user (including the author) still sees savedByCurrentUser: false.
    authenticateAsUser(author);
    const authorDetailResponse = await getResourceById(
      new Request(`http://localhost:3000/api/resources/${resourceId}`),
      { params: Promise.resolve({ id: resourceId }) },
    );
    const authorDetail = (await authorDetailResponse.json()) as {
      savedByCurrentUser: boolean;
    };
    expect(authorDetail.savedByCurrentUser).toBe(false);
  });

  it("unsaves a resource cleanly and isolates saved state per user", async () => {
    const userA = await authenticateAsNewUser({ name: "User A" });
    const resourceId = await createResourceViaApi({
      title: "Compiler Notes",
      files: [makeTextFile("lexing.txt", "DFA minimization\n")],
    });

    const userB = await authenticateAsNewUser({ name: "User B" });

    // Both users save the resource.
    authenticateAsUser(userA);
    await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    authenticateAsUser(userB);
    await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );

    // User B unsaves; User A's bookmark must remain intact.
    const unsaveResponse = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: false }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(unsaveResponse.status).toBe(200);
    expect(await unsaveResponse.json()).toEqual({
      success: true,
      saved: false,
    });

    // Repeating unsave on an already-unsaved resource remains idempotent.
    const repeatUnsaveResponse = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: false }),
      }),
      { params: Promise.resolve({ id: resourceId }) },
    );
    expect(repeatUnsaveResponse.status).toBe(200);
    expect(await repeatUnsaveResponse.json()).toEqual({
      success: true,
      saved: false,
    });

    expect(
      await db.saved_resources.findUnique({
        where: {
          user_id_resource_id: {
            user_id: userB.user_id,
            resource_id: resourceId,
          },
        },
      }),
    ).toBeNull();

    expect(
      await db.saved_resources.findUnique({
        where: {
          user_id_resource_id: {
            user_id: userA.user_id,
            resource_id: resourceId,
          },
        },
      }),
    ).not.toBeNull();
  });

  it("rejects malformed resource UUIDs with 400", async () => {
    await authenticateAsNewUser();

    const response = await toggleSaveResource(
      new Request("http://localhost:3000/api/resources/not-a-uuid/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid resource ID." });
  });

  it("returns 404 instead of 500 when saving a nonexistent resource UUID", async () => {
    await authenticateAsNewUser();
    const missingId = "00000000-0000-4000-8000-000000000099";

    const response = await toggleSaveResource(
      new Request(`http://localhost:3000/api/resources/${missingId}/save`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saved: true }),
      }),
      { params: Promise.resolve({ id: missingId }) },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Resource not found." });
    expect(await db.saved_resources.count()).toBe(0);
  });

  it("handles parallel concurrent saves without P2002 500s and concurrent DELETE cleanly", async () => {
    await authenticateAsNewUser({ name: "Author" });
    const resourceId = await createResourceViaApi({
      title: "Parallel Save Target",
      files: [makeTextFile("save.txt", "save me\n")],
    });

    const viewer = await authenticateAsNewUser({ name: "Parallel Saver" });
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        toggleSaveResource(
          new Request(
            `http://localhost:3000/api/resources/${resourceId}/save`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ saved: true }),
            },
          ),
          { params: Promise.resolve({ id: resourceId }) },
        ),
      ),
    );

    for (const res of results) {
      expect(res.status).toBe(200);
    }
    expect(
      await db.saved_resources.count({
        where: { user_id: viewer.user_id, resource_id: resourceId },
      }),
    ).toBe(1);

    await authenticateAsNewUser({ name: "Delete Owner" });
    const raceId = await createResourceViaApi({
      title: "Save vs Delete Target",
      files: [makeTextFile("race-save.txt", "race\n")],
    });

    const [saveRes, deleteRes] = await Promise.all([
      toggleSaveResource(
        new Request(`http://localhost:3000/api/resources/${raceId}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: true }),
        }),
        { params: Promise.resolve({ id: raceId }) },
      ),
      deleteResource(
        new Request(`http://localhost:3000/api/resources/${raceId}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: raceId }) },
      ),
    ]);

    expect([200, 404]).toContain(saveRes.status);
    expect(deleteRes.status).toBe(200);
  });

  it("propagates real DB failures on unsave instead of falsely succeeding", async () => {
    await authenticateAsNewUser({ name: "Author" });
    const resourceId = await createResourceViaApi({
      title: "Unsave Failure Target",
      files: [makeTextFile("unsave.txt", "content\n")],
    });

    const spy = vi
      .spyOn(db.saved_resources, "deleteMany")
      .mockRejectedValueOnce(new Error("DB unavailable"));

    try {
      const response = await toggleSaveResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: false }),
        }),
        { params: Promise.resolve({ id: resourceId }) },
      );

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: "Failed to update saved state.",
      });
    } finally {
      spy.mockRestore();
    }
  });

  it("rejects non-boolean saved values and malformed JSON with 400", async () => {
    await authenticateAsNewUser();
    const resourceId = await createResourceViaApi({
      title: "Boolean Validation Target",
      files: [makeTextFile("bool.txt", "validation\n")],
    });

    for (const badBody of [
      JSON.stringify({ saved: "false" }),
      JSON.stringify({ saved: 0 }),
      JSON.stringify({ saved: null }),
      JSON.stringify({ saved: [] }),
      JSON.stringify("false"),
      "{not-valid-json",
    ]) {
      const response = await toggleSaveResource(
        new Request(`http://localhost:3000/api/resources/${resourceId}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: badBody,
        }),
        { params: Promise.resolve({ id: resourceId }) },
      );

      expect(response.status).toBe(400);
    }
  });
});

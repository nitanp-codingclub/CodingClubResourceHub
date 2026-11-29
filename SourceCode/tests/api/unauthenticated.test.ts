import { describe, expect, it } from "vitest";
import { GET as getFile } from "@/app/api/files/[fileId]/route";
import { GET as downloadResourceZip } from "@/app/api/resources/[id]/download/route";
import {
  DELETE as deleteResource,
  GET as getResourceById,
  PATCH as updateResource,
} from "@/app/api/resources/[id]/route";
import { POST as toggleSaveResource } from "@/app/api/resources/[id]/save/route";
import { GET as getRecentResources } from "@/app/api/resources/recent/route";
import {
  POST as createResource,
  GET as listResources,
} from "@/app/api/resources/route";
import { GET as getSavedResources } from "@/app/api/resources/saved/route";
import { GET as getUploadedResources } from "@/app/api/resources/uploaded/route";

const SAMPLE_ID = "00000000-0000-4000-8000-000000000001";

function buildCreateFormData(): FormData {
  const formData = new FormData();
  formData.append("title", "Unauthenticated Resource");
  formData.append(
    "files",
    new File(["hello"], "notes.txt", { type: "text/plain" }),
  );
  return formData;
}

type UnauthenticatedRouteCase = {
  label: string;
  invoke: () => Promise<Response>;
};

const RESOURCE_AND_FILE_ROUTES: UnauthenticatedRouteCase[] = [
  {
    label: "GET /api/resources",
    invoke: () =>
      listResources(new Request("http://localhost:3000/api/resources")),
  },
  {
    label: "POST /api/resources",
    invoke: () =>
      createResource(
        new Request("http://localhost:3000/api/resources", {
          method: "POST",
          body: buildCreateFormData(),
        }),
      ),
  },
  {
    label: "GET /api/resources/uploaded",
    invoke: () =>
      getUploadedResources(
        new Request("http://localhost:3000/api/resources/uploaded"),
      ),
  },
  {
    label: "GET /api/resources/recent",
    invoke: () =>
      getRecentResources(
        new Request("http://localhost:3000/api/resources/recent"),
      ),
  },
  {
    label: "GET /api/resources/saved",
    invoke: () =>
      getSavedResources(
        new Request("http://localhost:3000/api/resources/saved"),
      ),
  },
  {
    label: "GET /api/resources/[id]",
    invoke: () =>
      getResourceById(
        new Request(`http://localhost:3000/api/resources/${SAMPLE_ID}`),
        { params: Promise.resolve({ id: SAMPLE_ID }) },
      ),
  },
  {
    label: "PATCH /api/resources/[id]",
    invoke: () =>
      updateResource(
        new Request(`http://localhost:3000/api/resources/${SAMPLE_ID}`, {
          method: "PATCH",
          body: buildCreateFormData(),
        }),
        { params: Promise.resolve({ id: SAMPLE_ID }) },
      ),
  },
  {
    label: "DELETE /api/resources/[id]",
    invoke: () =>
      deleteResource(
        new Request(`http://localhost:3000/api/resources/${SAMPLE_ID}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: SAMPLE_ID }) },
      ),
  },
  {
    label: "POST /api/resources/[id]/save",
    invoke: () =>
      toggleSaveResource(
        new Request(`http://localhost:3000/api/resources/${SAMPLE_ID}/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ saved: true }),
        }),
        { params: Promise.resolve({ id: SAMPLE_ID }) },
      ),
  },
  {
    label: "GET /api/resources/[id]/download",
    invoke: () =>
      downloadResourceZip(
        new Request(
          `http://localhost:3000/api/resources/${SAMPLE_ID}/download`,
        ),
        { params: Promise.resolve({ id: SAMPLE_ID }) },
      ),
  },
  {
    label: "GET /api/files/[fileId]",
    invoke: () =>
      getFile(new Request(`http://localhost:3000/api/files/${SAMPLE_ID}`), {
        params: Promise.resolve({ fileId: SAMPLE_ID }),
      }),
  },
];

describe("Step 2: unauthenticated requests return 401", () => {
  it.each(
    RESOURCE_AND_FILE_ROUTES,
  )("$label rejects unauthenticated requests with 401", async ({ invoke }) => {
    const response = await invoke();
    expect(response.status).toBe(401);

    const body = (await response.json()) as { error?: unknown };
    expect(typeof body.error).toBe("string");
    expect((body.error as string).length).toBeGreaterThan(0);
  });
});

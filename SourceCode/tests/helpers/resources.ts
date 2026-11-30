import { POST as createResource } from "@/app/api/resources/route";

export type ApiResourceSummary = {
  id: string;
  title: string;
  author: string;
  authorAvatar: string | null;
  tags: string[];
  fileTypes: string[];
  filesCount: number;
  linksCount: number;
  savedByCurrentUser: boolean;
  isOwner: boolean;
  createdAt: string;
};

export function makePdfFile(
  name = "sample.pdf",
  content = "%PDF-1.4\n% Sample PDF\n",
): File {
  return new File([content], name, { type: "application/pdf" });
}

export function makeTextFile(
  name = "notes.txt",
  content = "Sample text content\n",
): File {
  return new File([content], name, { type: "text/plain" });
}

export async function createResourceViaApi(options: {
  title: string;
  tags?: string[];
  links?: string[];
  files?: File[];
}): Promise<string> {
  const formData = new FormData();
  formData.append("title", options.title);
  for (const tag of options.tags ?? []) {
    formData.append("tags", tag);
  }
  for (const link of options.links ?? []) {
    formData.append("links", link);
  }
  for (const file of options.files ?? []) {
    formData.append("files", file);
  }

  const response = await createResource(
    new Request("http://localhost:3000/api/resources", {
      method: "POST",
      body: formData,
    }),
  );

  if (response.status !== 201) {
    const body = await response.text();
    throw new Error(
      `Expected 201 from POST /api/resources, got ${response.status}: ${body}`,
    );
  }

  const json = (await response.json()) as {
    success: boolean;
    data: { resource_id: string };
  };
  return json.data.resource_id;
}

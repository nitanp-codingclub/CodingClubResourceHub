import type { BrowserPreviewKind } from "@/lib/utils";

export const MAX_TEXT_PREVIEW_BYTES = 512 * 1024;

export type FilePreviewResult =
  | { status: "ready" }
  | { status: "text"; content: string; truncated: boolean }
  | { status: "error" }
  | { status: "aborted" };

async function readLimitedText(
  response: Response,
  maxBytes: number,
): Promise<{ content: string; truncated: boolean }> {
  if (!response.body) {
    const rawText = await response.text();
    const bytes = new TextEncoder().encode(rawText);
    if (bytes.byteLength <= maxBytes) {
      return { content: rawText, truncated: false };
    }
    return {
      content: new TextDecoder().decode(bytes.subarray(0, maxBytes)),
      truncated: true,
    };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let truncated = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (totalBytes + value.byteLength > maxBytes) {
        const remaining = maxBytes - totalBytes;
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          totalBytes += remaining;
        }
        truncated = true;
        await reader.cancel().catch(() => {});
        break;
      }

      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    content: new TextDecoder().decode(combined),
    truncated,
  };
}

export async function loadFilePreview(
  url: string,
  previewKind: Exclude<BrowserPreviewKind, "image">,
  signal?: AbortSignal,
  maxTextBytes = MAX_TEXT_PREVIEW_BYTES,
): Promise<FilePreviewResult> {
  try {
    const response = await fetch(url, {
      method: previewKind === "pdf" ? "HEAD" : "GET",
      credentials: "same-origin",
      signal,
    });

    if (signal?.aborted) {
      return { status: "aborted" };
    }

    if (!response.ok) {
      return { status: "error" };
    }

    if (previewKind === "pdf") {
      return { status: "ready" };
    }

    const { content, truncated } = await readLimitedText(
      response,
      maxTextBytes,
    );
    if (signal?.aborted) {
      return { status: "aborted" };
    }

    return {
      status: "text",
      content,
      truncated,
    };
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      return { status: "aborted" };
    }
    return { status: "error" };
  }
}

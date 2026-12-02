import { afterEach, describe, expect, it, vi } from "vitest";
import { loadFilePreview } from "@/lib/filePreview";

describe("loadFilePreview", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("probes PDFs with HEAD and surfaces HTTP errors without rendering raw JSON", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(
        Response.json({ error: "File not found" }, { status: 404 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const okResult = await loadFilePreview("/api/files/1", "pdf");
    expect(okResult).toEqual({ status: "ready" });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/files/1",
      expect.objectContaining({ method: "HEAD" }),
    );

    const errorResult = await loadFilePreview("/api/files/missing", "pdf");
    expect(errorResult).toEqual({ status: "error" });
  });

  it("loads text previews safely and truncates oversized text streams", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("Hello syllabus", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        }),
      )
      .mockResolvedValueOnce(
        new Response("abcdefghij", {
          status: 200,
          headers: { "Content-Type": "text/plain" },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ error: "Unauthorized" }, { status: 401 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const textResult = await loadFilePreview("/api/files/2", "text");
    expect(textResult).toEqual({
      status: "text",
      content: "Hello syllabus",
      truncated: false,
    });

    const truncatedResult = await loadFilePreview(
      "/api/files/3",
      "text",
      undefined,
      4,
    );
    expect(truncatedResult).toEqual({
      status: "text",
      content: "abcd",
      truncated: true,
    });

    const authError = await loadFilePreview("/api/files/4", "text");
    expect(authError).toEqual({ status: "error" });
  });

  it("treats aborted requests cleanly without marking previews as failed", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn().mockImplementationOnce(() => {
      controller.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await loadFilePreview(
      "/api/files/5",
      "pdf",
      controller.signal,
    );
    expect(result).toEqual({ status: "aborted" });
  });
});

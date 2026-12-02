import { describe, expect, it } from "vitest";
import { FileValidationError, saveFileLocally } from "@/lib/storage";
import { listTestCreatedUploads } from "../helpers/disk";

function makeFailingStreamFile(name: string): File {
  let chunkCount = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunkCount += 1;
      if (chunkCount === 1) {
        controller.enqueue(new Uint8Array(1024).fill(0x41));
        return;
      }
      controller.error(new Error("Simulated stream read failure"));
    },
  });

  return {
    name,
    type: "text/plain",
    size: 2048,
    stream: () => stream,
  } as unknown as File;
}

function makeLateNullByteFile(name: string): File {
  let chunkCount = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunkCount += 1;
      if (chunkCount === 1) {
        controller.enqueue(new Uint8Array(1024).fill(0x41));
        return;
      }
      if (chunkCount === 2) {
        controller.enqueue(new Uint8Array([0x00, 0x42]));
        return;
      }
      controller.close();
    },
  });

  return {
    name,
    type: "text/plain",
    size: 1026,
    stream: () => stream,
  } as unknown as File;
}

describe("saveFileLocally stream cleanup", () => {
  it("closes handle and unlinks partial file when stream read aborts mid-upload", async () => {
    await expect(
      saveFileLocally(makeFailingStreamFile("aborted.txt")),
    ).rejects.toThrow("Simulated stream read failure");

    expect(await listTestCreatedUploads()).toEqual([]);
  });

  it("closes handle and unlinks partial file when a late chunk contains null bytes", async () => {
    await expect(
      saveFileLocally(makeLateNullByteFile("late-binary.txt")),
    ).rejects.toBeInstanceOf(FileValidationError);

    expect(await listTestCreatedUploads()).toEqual([]);
  });
});

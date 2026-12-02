import { describe, expect, it } from "vitest";
import {
  FileValidationError,
  MAX_TOTAL_UPLOAD_BYTES,
  validateUploadBatch,
} from "@/lib/storage";

describe("H-01: validateUploadBatch cumulative resource size cap", () => {
  it("rejects adding new files when existingBytes + newFiles exceeds MAX_TOTAL_UPLOAD_BYTES", () => {
    const existingBytes = MAX_TOTAL_UPLOAD_BYTES - 1024;
    const newFile = new File([new Uint8Array(2048)], "extra.txt", {
      type: "text/plain",
    });

    expect(() => validateUploadBatch([newFile], 1, existingBytes)).toThrow(
      FileValidationError,
    );
  });

  it("allows adding files up to MAX_TOTAL_UPLOAD_BYTES and allows metadata-only edits without new files", () => {
    const existingBytes = MAX_TOTAL_UPLOAD_BYTES - 2048;
    const fittingFile = new File([new Uint8Array(2048)], "fits.txt", {
      type: "text/plain",
    });

    expect(() =>
      validateUploadBatch([fittingFile], 1, existingBytes),
    ).not.toThrow();

    expect(() =>
      validateUploadBatch([], 2, MAX_TOTAL_UPLOAD_BYTES + 1024),
    ).not.toThrow();
  });
});

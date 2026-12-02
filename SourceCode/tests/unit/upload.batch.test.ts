import { describe, expect, it } from "vitest";
import {
  FileValidationError,
  MAX_TOTAL_UPLOAD_BYTES,
  validateUploadBatch,
} from "@/lib/storage";
import {
  extractSanitizedBaseName,
  getNormalizedFileExtension,
} from "@/lib/uploadRules";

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

describe("M-01: filename sanitization and extension normalization", () => {
  it("strips POSIX/Windows directory traversal prefixes, leading dots, and control characters", () => {
    expect(extractSanitizedBaseName("../../../../etc/passwd.txt")).toBe(
      "passwd.txt",
    );
    expect(extractSanitizedBaseName("C:\\Users\\alice\\notes.txt")).toBe(
      "notes.txt",
    );
    expect(extractSanitizedBaseName("  ..notes\r\n.txt  ")).toBe("notes.txt");
    expect(extractSanitizedBaseName(".pdf")).toBe("pdf");
  });

  it("extracts extensions consistently and rejects dotfiles without a stem", () => {
    expect(getNormalizedFileExtension("Lecture.PDF")).toBe(".pdf");
    expect(getNormalizedFileExtension("C:\\dir\\main.ts")).toBe(".ts");
    expect(getNormalizedFileExtension(".pdf")).toBe("");
    expect(getNormalizedFileExtension("..pdf")).toBe("");
    expect(getNormalizedFileExtension("foo/.pdf")).toBe("");
    expect(getNormalizedFileExtension("README")).toBe("");
  });
});

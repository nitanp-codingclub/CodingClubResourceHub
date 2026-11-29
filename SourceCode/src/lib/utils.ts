import type { ResourceFileType } from "@/types/resource";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function formatRelativeDate(dateInput?: string | Date): string | null {
  if (!dateInput) return null;
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const diffSeconds = Math.round(diffMs / 1000);
  const diffMinutes = Math.round(diffSeconds / 60);
  const diffHours = Math.round(diffMinutes / 60);
  const diffDays = Math.round(diffHours / 24);

  if (diffSeconds < 60) return "just now";
  if (diffMinutes < 60)
    return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  if (diffHours < 24)
    return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  if (diffDays < 30) return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatViewCount(views?: number): string | null {
  if (views === undefined || views === null) return null;
  return `${views.toLocaleString()} view${views === 1 ? "" : "s"}`;
}

export function formatFileSize(fileSize: number): string {
  const megabyte = 1024 * 1024;
  if (fileSize > megabyte) {
    return `${(fileSize / megabyte).toLocaleString(undefined, { maximumFractionDigits: 2 })} MB`;
  }

  return `${Math.round(fileSize / 1024).toLocaleString()} KB`;
}

export function getInitials(name?: string): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getFriendlyFileType(
  rawType: string,
  fileName?: string,
): string {
  if (fileName?.includes(".")) {
    const ext = fileName.split(".").pop()?.toUpperCase();
    if (ext) return ext;
  }

  const mimeMap: Record<string, string> = {
    "application/pdf": "PDF",
    "application/msword": "DOC",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "DOCX",
    "application/vnd.ms-excel": "XLS",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
    "application/vnd.ms-powerpoint": "PPT",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      "PPTX",
    "text/plain": "TXT",
    "text/csv": "CSV",
  };

  const clean = rawType.toLowerCase().trim();
  if (mimeMap[clean]) return mimeMap[clean];

  if (!clean.includes("/")) return clean.toUpperCase();

  return "FILE";
}

// Maps the friendly type from getFriendlyFileType (e.g. "PDF", "DOCX") onto the
// lowercase ResourceFileType values the UI components expect.
export function toResourceFileType(friendlyType: string): ResourceFileType {
  switch (friendlyType.toLowerCase()) {
    case "pdf":
      return "pdf";
    case "doc":
    case "docx":
      return "doc";
    case "ppt":
    case "pptx":
      return "ppt";
    case "xls":
    case "xlsx":
    case "csv":
      return "xls";
    default:
      return "txt";
  }
}

export type BrowserPreviewKind = "pdf" | "image" | "text";

// Must stay aligned with INLINE_SAFE_MIME in /api/files/[fileId]/route.ts.
const BROWSER_OPENABLE_KIND_BY_EXT: Record<string, BrowserPreviewKind> = {
  ".pdf": "pdf",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".gif": "image",
  ".webp": "image",
  ".txt": "text",
  ".md": "text",
  ".csv": "text",
};

function getLowerFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return "";
  return trimmed.slice(lastDot).toLowerCase();
}

export function getBrowserPreviewKind(
  fileName: string,
): BrowserPreviewKind | null {
  const ext = getLowerFileExtension(fileName);
  return BROWSER_OPENABLE_KIND_BY_EXT[ext] ?? null;
}

export function isBrowserOpenableFile(fileName: string): boolean {
  return getBrowserPreviewKind(fileName) !== null;
}

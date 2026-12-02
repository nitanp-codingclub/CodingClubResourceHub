export const MAX_TITLE_LENGTH = 200;
export const MAX_TAGS_COUNT = 20;
export const MAX_TAG_LENGTH = 50;
export const MAX_LINKS_PER_RESOURCE = 50;
export const MAX_URL_LENGTH = 2048;
export const MAX_LINK_TITLE_LENGTH = 200;
export const MAX_FILENAME_LENGTH = 180;
export const MAX_FILE_SIZE_MB = 30;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const MAX_TOTAL_UPLOAD_MB = 60;
export const MAX_TOTAL_UPLOAD_BYTES = MAX_TOTAL_UPLOAD_MB * 1024 * 1024;
export const MAX_FILES_PER_RESOURCE = 20;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  ".pdf",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".yaml",
  ".yml",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".odt",
  ".ods",
  ".odp",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".zip",
  ".tar",
  ".gz",
  ".py",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".java",
  ".ts",
  ".tsx",
  ".css",
  ".sql",
  ".ipynb",
  ".rs",
  ".go",
] as const;

export const ALLOWED_EXTENSION_NAMES = ALLOWED_UPLOAD_EXTENSIONS.map((ext) =>
  ext.slice(1),
);

function stripControlCharacters(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
}

/**
 * Strip directory prefixes, control characters, and leading dots so both client
 * and server inspect the same sanitized basename.
 */
export function extractSanitizedBaseName(rawName: string): string {
  const withoutControls = stripControlCharacters(rawName);
  const baseName = withoutControls.split(/[/\\]/).pop() ?? "";
  return baseName.trim().replace(/^\.+/, "").trim();
}

/**
 * Extract a lowercased `.ext` suffix consistently across client and server.
 * Returns "" for empty names, directory-only names, or dotfiles like `.pdf`.
 */
export function getNormalizedFileExtension(fileName: string): string {
  const clean = extractSanitizedBaseName(fileName);
  const lastDot = clean.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === clean.length - 1) {
    return "";
  }
  return clean.slice(lastDot).toLowerCase();
}

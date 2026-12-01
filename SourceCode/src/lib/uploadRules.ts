export const MAX_TITLE_LENGTH = 200;
export const MAX_TAGS_COUNT = 20;
export const MAX_TAG_LENGTH = 50;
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

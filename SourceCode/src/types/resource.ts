export type Resource = {
  id: string;
  title: string;
  description?: string;
};

export type ResourceLink = {
  id: string;
  url: string;
};

export type CreateResourcePayload = {
  title: string;
  tags: string[];
  files: File[];
  links: string[];
};

export type CreateResourceResult = {
  success: boolean;
  resourceId?: string;
  error?: string;
};

// Lightweight shape used anywhere a resource is displayed as a card
// (Home page saved/recently-viewed grids, Browse results, etc).
export type ResourceFileType = "pdf" | "doc" | "ppt" | "xls" | "txt" | "link";

export type ResourceSummary = {
  id: string;
  title: string;
  author: string;
  fileTypes: string[];
  linksCount?: number;
  tags: string[];
  savedByCurrentUser?: boolean;
  isOwner?: boolean;
  canDelete?: boolean;
};

export type ResourceFile = {
  id: string;
  name: string;
  size?: number;
  type: ResourceFileType;
  url: string;
  fileObject?: File;
};

export type ResourceExternalLink = {
  id: string;
  title: string;
  url: string;
  verificationStatus?: string | null;
};

export type ResourceUploader = {
  id?: string;
  name: string;
  role?: string;
  avatarUrl?: string;
};

export type ResourceDetail = {
  id: string;
  title: string;
  author: string;
  tags: string[];
  files: ResourceFile[];
  links: ResourceExternalLink[];
  views?: number;
  createdAt?: string;
  uploader: ResourceUploader;
  uploaderId?: string;
  savedByCurrentUser?: boolean;
};

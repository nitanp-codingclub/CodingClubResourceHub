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

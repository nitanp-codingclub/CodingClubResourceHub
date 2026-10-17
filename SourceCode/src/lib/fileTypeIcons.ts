import type { ResourceFileType } from "@/types/resource";

export const FILE_TYPE_ICON: Record<ResourceFileType, string> = {
  pdf: "PDF",
  doc: "DOC",
  ppt: "PPT",
  xls: "XLS",
  txt: "TXT",
  link: "LINK",
};

export function iconForFileTypes(fileTypes: ResourceFileType[]) {
  return FILE_TYPE_ICON[fileTypes[0]] ?? "FILE";
}

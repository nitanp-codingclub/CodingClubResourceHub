import type { ResourceFileType } from "@/types/resource";

export const FILE_TYPE_ICON: Record<ResourceFileType, string> = {
  pdf: "📕",
  doc: "📘",
  ppt: "📙",
  xls: "📗",
  txt: "📄",
  link: "🔗",
};

export function iconForFileTypes(fileTypes: ResourceFileType[]) {
  return FILE_TYPE_ICON[fileTypes[0]] ?? "📁";
}
import { FILE_TYPE_ICON } from "@/lib/fileTypeIcons";
import type { ResourceFileType } from "@/types/resource";

import styles from "./ResourceFileItem.module.css";

type ResourceFileItemProps = { type: ResourceFileType; label: string; url: string };

export function ResourceFileItem({ type, label, url }: ResourceFileItemProps) {
  const isExternalLink = type === "link";
  return (
    <a
      className={styles.item}
      href={url}
      rel={isExternalLink ? "noopener noreferrer" : undefined}
      target={isExternalLink ? "_blank" : undefined}
    >
      <span aria-hidden="true" className={styles.icon}>{FILE_TYPE_ICON[type]}</span>
      <span className={styles.badge}>{type.toUpperCase()}</span>
      <span className={styles.label}>{label}</span>
      <span aria-hidden="true" className={styles.openIndicator}>{isExternalLink ? "↗" : "⇩"}</span>
    </a>
  );
}
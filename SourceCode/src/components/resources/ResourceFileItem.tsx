import { FileTypeIcon } from "@/components/ui/Icons";
import type { ResourceFileType } from "@/types/resource";

import styles from "./ResourceFileItem.module.css";

type ResourceFileItemProps = { type: ResourceFileType; label: string; size?: number; url: string };

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResourceFileItem({ type, label, size, url }: ResourceFileItemProps) {
  const isExternalLink = type === "link";
  return (
    <div className={styles.item}>
      {/* The whole row is clickable: this link's ::after stretches over the row. */}
      <a
        aria-label={`View ${label}`}
        className={styles.viewLink}
        href={url}
        rel="noopener noreferrer"
        target="_blank"
      >
        <span aria-hidden="true" className={styles.icon}>
          <FileTypeIcon type={type} />
        </span>
        <span className={styles.badge}>{type.toUpperCase()}</span>
        <span className={styles.label}>{label}</span>
        {size !== undefined && <span className={styles.size}>{formatFileSize(size)}</span>}
      </a>
      {isExternalLink ? (
        <span aria-hidden="true" className={styles.openIndicator}>↗</span>
      ) : (
        <a
          aria-label={`Download ${label}`}
          className={styles.downloadButton}
          download={label}
          href={url}
          title="Download"
        >
          <span aria-hidden="true" className={styles.downloadIcon}>⇩</span>
          <span className={styles.downloadLabel}>Download</span>
        </a>
      )}
    </div>
  );
}

import { Download, ExternalLink } from "lucide-react";
import { formatFileSize } from "@/lib/utils";
import { normalizeSafeExternalUrl } from "@/lib/url";
import type { ResourceFileType } from "@/types/resource";

import styles from "./ResourceFileItem.module.css";

type ResourceFileItemProps = {
  type: ResourceFileType;
  label: string;
  size?: number;
  url: string;
};

export function ResourceFileItem({
  type,
  label,
  size,
  url,
}: ResourceFileItemProps) {
  const isExternalLink = type === "link";
  const safeHref = isExternalLink ? (normalizeSafeExternalUrl(url) ?? "#") : url;
  const hasValidExternalHref = !isExternalLink || safeHref !== "#";

  return (
    <div className={styles.item}>
      {/* The whole row is clickable: this link's ::after stretches over the row. */}
      <a
        aria-label={`View ${label}`}
        className={styles.viewLink}
        href={safeHref}
        rel={hasValidExternalHref ? "noopener noreferrer" : undefined}
        target={hasValidExternalHref ? "_blank" : undefined}
      >
        <span className={styles.badge}>{type.toUpperCase()}</span>
        <span className={styles.label}>{label}</span>
        {size !== undefined && (
          <span className={styles.size}>{formatFileSize(size)}</span>
        )}
      </a>
      {isExternalLink ? (
        <ExternalLink
          aria-hidden="true"
          className={styles.openIndicator}
          size={16}
          strokeWidth={1.8}
        />
      ) : (
        <a
          aria-label={`Download ${label}`}
          className={styles.downloadButton}
          download={label}
          href={url}
          title="Download"
        >
          <Download
            aria-hidden="true"
            className={styles.downloadIcon}
            size={16}
            strokeWidth={1.8}
          />
          <span className={styles.downloadLabel}>Download</span>
        </a>
      )}
    </div>
  );
}

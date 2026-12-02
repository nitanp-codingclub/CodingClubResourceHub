import { Download, ExternalLink } from "lucide-react";
import { normalizeSafeExternalUrl } from "@/lib/url";
import { formatFileSize, isBrowserOpenableFile } from "@/lib/utils";
import type { ResourceFileType } from "@/types/resource";

import styles from "./ResourceFileItem.module.css";

type ResourceFileItemProps = {
  type: ResourceFileType;
  label: string;
  size?: number;
  url: string;
  verificationStatus?: string | null;
  isSelected?: boolean;
  onSelect?: () => void;
};

export function ResourceFileItem({
  type,
  label,
  size,
  url,
  verificationStatus,
  isSelected = false,
  onSelect,
}: ResourceFileItemProps) {
  const isExternalLink = type === "link";
  const isUnverifiedLink =
    isExternalLink && verificationStatus === "unverified";
  const safeHref = isExternalLink
    ? (normalizeSafeExternalUrl(url) ?? "#")
    : url;
  const hasValidExternalHref = safeHref !== "#";
  const canOpenInNewTab = !isExternalLink && isBrowserOpenableFile(label);

  function handleDoubleClick() {
    if (!canOpenInNewTab || !url) return;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const rowContent = (
    <>
      <span className={styles.badge}>{type.toUpperCase()}</span>
      <span className={styles.label}>{label}</span>
      {isUnverifiedLink && (
        <span
          className={styles.unverifiedPill}
          title="Safe Browsing verification was unavailable when this link was saved"
        >
          Unverified
        </span>
      )}
      {size !== undefined && (
        <span className={styles.size}>{formatFileSize(size)}</span>
      )}
    </>
  );

  return (
    <div className={`${styles.item} ${isSelected ? styles.itemSelected : ""}`}>
      {/* The whole row is clickable: this element's ::after stretches over the row. */}
      {isExternalLink ? (
        <a
          aria-label={`View ${label}`}
          className={styles.viewLink}
          href={safeHref}
          rel={hasValidExternalHref ? "noopener noreferrer" : undefined}
          target={hasValidExternalHref ? "_blank" : undefined}
        >
          {rowContent}
        </a>
      ) : (
        <button
          aria-label={
            canOpenInNewTab
              ? `Preview ${label}. Double-click to open in a new tab`
              : `Preview ${label}`
          }
          aria-pressed={isSelected}
          className={`${styles.viewLink} ${styles.fileButton}`}
          onClick={onSelect}
          onDoubleClick={handleDoubleClick}
          title={
            canOpenInNewTab
              ? "Click to preview • Double-click to open in a new tab"
              : "Click to select file"
          }
          type="button"
        >
          {rowContent}
        </button>
      )}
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

"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";

import { BookmarkIcon, FileTypeIcon } from "@/components/ui/Icons";
import type { ResourceSummary } from "@/types/resource";

import styles from "./ResourceCard.module.css";

function iconForResource(fileTypes: string[]) {
  return fileTypes?.[0] ?? "txt";
}

export type ResourceCardProps = ResourceSummary & {
  onToggleSave?: (id: string) => void;
  onDelete?: (id: string) => void;
  isDeleting?: boolean;
  isSavePending?: boolean;
};

export function ResourceCard({
  id,
  title,
  author,
  fileTypes,
  linksCount,
  tags,
  savedByCurrentUser,
  isOwner,
  canDelete,
  onToggleSave,
  onDelete,
  isDeleting = false,
  isSavePending = false,
}: ResourceCardProps) {
  const badgeLabels = Array.from(
    new Set([
      ...fileTypes.map((type) => type.toUpperCase()),
      ...((linksCount ?? 0) > 0 ? ["LINK"] : []),
    ]),
  );
  const showDelete = Boolean((isOwner || canDelete) && onDelete);

  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <span aria-hidden="true" className={styles.icon}>
          <FileTypeIcon type={iconForResource(fileTypes)} />
        </span>

        <Link className={styles.title} href={`/resource/${id}`}>
          {title}
        </Link>

        {(onToggleSave || showDelete) && (
          <div className={styles.cardActions}>
            {onToggleSave && (
              <button
                aria-busy={isSavePending || undefined}
                aria-label={
                  savedByCurrentUser ? "Remove from saved" : "Save resource"
                }
                aria-pressed={Boolean(savedByCurrentUser)}
                className={`${styles.saveButton} ${
                  savedByCurrentUser ? styles.saveButtonActive : ""
                }`}
                onClick={() => onToggleSave(id)}
                type="button"
              >
                <BookmarkIcon active={savedByCurrentUser === true} />
              </button>
            )}
            {showDelete && (
              <button
                aria-label={`Delete ${title}`}
                className={styles.deleteButton}
                disabled={isDeleting}
                onClick={() => onDelete?.(id)}
                title="Delete resource"
                type="button"
              >
                <Trash2 aria-hidden="true" size={15} strokeWidth={1.8} />
              </button>
            )}
          </div>
        )}
      </div>

      <p className={styles.author}>
        <span className={styles.metaLabel}>Author:</span> {author}
      </p>

      <div className={styles.fileRow}>
        <span className={styles.metaLabel}>Consists Of:</span>

        <div className={styles.badgeGroup}>
          {badgeLabels.map((label) => (
            <span className={styles.fileBadge} key={label}>
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.tagRow}>
        <span className={styles.metaLabel}>Tags:</span>

        <div className={styles.badgeGroup}>
          {tags.length > 0 ? (
            tags.map((tag) => (
              <span className={styles.tagBadge} key={tag}>
                {tag}
              </span>
            ))
          ) : (
            <span className={styles.noTags}>—</span>
          )}
        </div>
      </div>
    </article>
  );
}

"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { FileTypeIcon, StarIcon } from "@/components/ui/Icons";
import type { ResourceFileType, ResourceSummary } from "@/types/resource";

import styles from "./ResourceCard.module.css";

function iconForResource(fileTypes: ResourceFileType[]) {
  return fileTypes?.[0] ?? "txt";
}

export type ResourceCardProps = ResourceSummary & {
  onToggleSave?: (id: string) => void;
  onDelete?: (id: string) => void;
  isDeleting?: boolean;
};

export function ResourceCard({
  id,
  title,
  author,
  fileTypes,
  tags,
  savedByCurrentUser,
  isOwner,
  onToggleSave,
  onDelete,
  isDeleting = false,
}: ResourceCardProps) {
  const router = useRouter();

  const handleCardClick = () => {
    router.push(`/resource/${id}`);
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      router.push(`/resource/${id}`);
    }
  };

  const uniqueFileTypes = Array.from(new Set(fileTypes));
  const showDelete = Boolean(isOwner && onDelete);

  return (
    <article
      className={styles.card}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      role="link"
      tabIndex={0}
    >
      <div className={styles.cardHeader}>
        <span aria-hidden="true" className={styles.icon}>
          <FileTypeIcon type={iconForResource(fileTypes)} />
        </span>

        <Link
          className={styles.title}
          href={`/resource/${id}`}
          onClick={(event) => event.stopPropagation()}
        >
          {title}
        </Link>

        {(onToggleSave || showDelete) && (
          <div className={styles.cardActions}>
            {onToggleSave && (
              <button
                aria-label={
                  savedByCurrentUser ? "Remove from saved" : "Save resource"
                }
                aria-pressed={savedByCurrentUser}
                className={`${styles.saveButton} ${
                  savedByCurrentUser ? styles.saveButtonActive : ""
                }`}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleSave(id);
                }}
                type="button"
              >
                <StarIcon active={savedByCurrentUser === true} />
              </button>
            )}
            {showDelete && (
              <button
                aria-label={`Delete ${title}`}
                className={styles.deleteButton}
                disabled={isDeleting}
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete?.(id);
                }}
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
          {uniqueFileTypes.map((type) => (
            <span className={styles.fileBadge} key={type}>
              {type.toUpperCase()}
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

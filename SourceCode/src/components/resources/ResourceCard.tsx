"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { FILE_TYPE_ICON } from "@/lib/fileTypeIcons";
import type { ResourceFileType, ResourceSummary } from "@/types/resource";

import styles from "./ResourceCard.module.css";

function iconForResource(fileTypes: ResourceFileType[]) 
{
	const primary = fileTypes?.[0];
	return primary ? FILE_TYPE_ICON[primary] ?? "📁" : "📁";
}

export type ResourceCardProps = ResourceSummary & {
  onToggleSave?: (id: string) => void;
};

export function ResourceCard({
  id,
  title,
  author,
  fileTypes,
  tags,
  savedByCurrentUser,
  onToggleSave,
}: ResourceCardProps) {
  const router = useRouter();

  const handleCardClick = () => {
    router.push(`/resource/${id}`);
  };

  const handleCardKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      router.push(`/resource/${id}`);
    }
  };

  const uniqueFileTypes = Array.from(new Set(fileTypes));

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
          {iconForResource(fileTypes)}
        </span>

        <Link
          className={styles.title}
          href={`/resource/${id}`}
          onClick={(event) => event.stopPropagation()}
        >
          {title}
        </Link>

        {onToggleSave && (
          <button
            aria-label={
              savedByCurrentUser
                ? "Remove from saved"
                : "Save resource"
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
            {savedByCurrentUser ? "★" : "☆"}
          </button>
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
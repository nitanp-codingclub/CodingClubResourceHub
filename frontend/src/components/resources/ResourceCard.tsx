"use client";

import Link from "next/link";

import type { ResourceFileType, ResourceSummary } from "@/types/resource";

import styles from "./ResourceCard.module.css";

const FILE_TYPE_ICON: Record<ResourceFileType, string> = {
  pdf: "📕",
  doc: "📘",
  ppt: "📙",
  xls: "📗",
  txt: "📄",
  link: "🔗",
};

function iconForResource(fileTypes: ResourceFileType[]) {
  return FILE_TYPE_ICON[fileTypes[0]] ?? "📁";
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
  return (
    <article className={styles.card}>
      <div className={styles.cardHeader}>
        <span aria-hidden="true" className={styles.icon}>
          {iconForResource(fileTypes)}
        </span>
        <Link className={styles.title} href={`/resource/${id}`}>
          {title}
        </Link>
        {onToggleSave && (
          <button
            aria-label={savedByCurrentUser ? "Remove from saved" : "Save resource"}
            aria-pressed={savedByCurrentUser}
            className={`${styles.saveButton} ${savedByCurrentUser ? styles.saveButtonActive : ""}`}
            onClick={() => onToggleSave(id)}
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
          {fileTypes.map((type) => (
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

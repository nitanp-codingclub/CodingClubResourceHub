"use client";

import styles from "./LoadMoreButton.module.css";

type LoadMoreButtonProps = {
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
  onLoadMore: () => void;
};

export function LoadMoreButton({
  hasMore,
  isLoading,
  error,
  onLoadMore,
}: LoadMoreButtonProps) {
  if (!hasMore && !error) return null;

  return (
    <div className={styles.container}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {hasMore && (
        <button
          className={styles.button}
          disabled={isLoading}
          onClick={onLoadMore}
          type="button"
        >
          {isLoading ? "Loading..." : "Load more"}
        </button>
      )}
    </div>
  );
}

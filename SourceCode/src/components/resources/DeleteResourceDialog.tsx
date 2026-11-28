"use client";

import { AlertTriangle, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import styles from "./DeleteResourceDialog.module.css";

export type DeleteResourceDialogProps = {
  isOpen: boolean;
  resourceTitle?: string;
  isDeleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteResourceDialog({
  isOpen,
  resourceTitle,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: DeleteResourceDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
        onCancel();
      }
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    const timer = setTimeout(() => {
      cancelButtonRef.current?.focus();
    }, 20);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, isDeleting, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      aria-describedby={descriptionId}
      aria-labelledby={titleId}
      aria-modal="true"
      className={styles.overlay}
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onCancel();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isDeleting) {
          onCancel();
        }
      }}
      role="dialog"
    >
      <div className={styles.dialog}>
        <header className={styles.header}>
          <div className={styles.titleRow}>
            <span aria-hidden="true" className={styles.titleIcon}>
              <AlertTriangle size={18} strokeWidth={1.8} />
            </span>
            <h2 className={styles.title} id={titleId}>
              Delete Resource
            </h2>
          </div>
          <button
            aria-label="Close confirmation dialog"
            className={styles.closeButton}
            disabled={isDeleting}
            onClick={onCancel}
            type="button"
          >
            <X aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        </header>

        <div className={styles.body}>
          {resourceTitle && (
            <p className={styles.resourceName} title={resourceTitle}>
              {resourceTitle}
            </p>
          )}
          <p className={styles.message} id={descriptionId}>
            Are you sure you want to delete this resource? This action cannot be
            undone.
          </p>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>

        <div className={styles.actions}>
          <button
            className={styles.cancelButton}
            disabled={isDeleting}
            onClick={onCancel}
            ref={cancelButtonRef}
            type="button"
          >
            Cancel
          </button>
          <button
            className={styles.deleteButton}
            disabled={isDeleting}
            onClick={onConfirm}
            type="button"
          >
            <Trash2 aria-hidden="true" size={15} strokeWidth={1.8} />
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

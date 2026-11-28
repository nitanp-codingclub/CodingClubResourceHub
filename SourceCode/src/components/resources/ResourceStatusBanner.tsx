"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";

import styles from "./ResourceStatusBanner.module.css";

export type StatusBannerMessage = {
  type: "success" | "error";
  text: string;
};

type ResourceStatusBannerProps = {
  message: StatusBannerMessage | null;
  onDismiss: () => void;
};

export function ResourceStatusBanner({
  message,
  onDismiss,
}: ResourceStatusBannerProps) {
  if (!message) return null;

  const isError = message.type === "error";
  const content = (
    <>
      <div className={styles.content}>
        {isError ? (
          <AlertCircle aria-hidden="true" size={17} strokeWidth={1.8} />
        ) : (
          <CheckCircle2 aria-hidden="true" size={17} strokeWidth={1.8} />
        )}
        <span>{message.text}</span>
      </div>
      <button
        aria-label="Dismiss message"
        className={styles.dismiss}
        onClick={onDismiss}
        type="button"
      >
        <X aria-hidden="true" size={16} strokeWidth={1.8} />
      </button>
    </>
  );

  if (isError) {
    return (
      <div className={`${styles.banner} ${styles.errorBanner}`} role="alert">
        {content}
      </div>
    );
  }

  return (
    <output className={`${styles.banner} ${styles.successBanner}`}>
      {content}
    </output>
  );
}

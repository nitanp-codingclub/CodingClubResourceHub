"use client";

import { AlertTriangle, ArrowLeft, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { Navbar } from "@/components/layout/Navbar";
import stateStyles from "./not-found.module.css";
import styles from "./page.module.css";

export default function ResourceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Resource detail page failed to load:", error);
  }, [error]);
  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={stateStyles.wrapper}>
          <span aria-hidden="true" className={stateStyles.icon}>
            <AlertTriangle size={28} strokeWidth={1.8} />
          </span>
          <h1 className={stateStyles.title}>Something went wrong</h1>
          <p className={stateStyles.description}>
            We couldn&apos;t load this resource. Please try again.
          </p>
          <div className={stateStyles.actionsRow}>
            <button
              className={stateStyles.actionButton}
              onClick={reset}
              type="button"
            >
              <RotateCcw aria-hidden="true" size={16} strokeWidth={1.8} />
              Try again
            </button>
            <Link
              className={`${stateStyles.actionButton} ${stateStyles.secondaryButton}`}
              href="/browse"
            >
              <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.8} />
              Back to Browse
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

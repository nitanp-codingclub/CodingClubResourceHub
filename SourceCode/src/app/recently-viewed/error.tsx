"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

import { Navbar } from "@/components/layout/Navbar";
import styles from "@/components/shared/ListPage.module.css";
import stateStyles from "@/components/shared/StateStyles.module.css";

type RecentlyViewedErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function RecentlyViewedError({
  error,
  reset,
}: RecentlyViewedErrorProps) {
  useEffect(() => {
    console.error("Recently viewed page failed to load:", error);
  }, [error]);

  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={stateStyles.wrapper}>
          <span aria-hidden="true" className={stateStyles.icon}>
            <AlertTriangle aria-hidden="true" size={28} strokeWidth={1.8} />
          </span>
          <h1 className={stateStyles.title}>
            Couldn&apos;t load recently viewed resources
          </h1>
          <p className={stateStyles.description}>
            Something went wrong while loading your recently viewed resources.
            Please try again.
          </p>
          <button
            className={stateStyles.actionButton}
            onClick={() => reset()}
            type="button"
          >
            <RotateCcw aria-hidden="true" size={16} strokeWidth={1.8} />
            Try again
          </button>
        </div>
      </main>
    </div>
  );
}

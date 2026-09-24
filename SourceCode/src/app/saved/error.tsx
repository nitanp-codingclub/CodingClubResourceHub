"use client";

import { useEffect } from "react";

import { Navbar } from "@/components/layout/Navbar";

import styles from "./page.module.css";
import stateStyles from "./error.module.css";

type SavedErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function SavedError({ error, reset }: SavedErrorProps) {
  useEffect(() => {
    console.error("Saved resources page failed to load:", error);
  }, [error]);

  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={stateStyles.wrapper}>
          <span aria-hidden="true" className={stateStyles.icon}>
            ⚠️
          </span>
          <h1 className={stateStyles.title}>Couldn&apos;t load saved resources</h1>
          <p className={stateStyles.description}>
            Something went wrong while loading your saved resources. Please
            try again.
          </p>
          <button
            className={stateStyles.actionButton}
            onClick={() => reset()}
            type="button"
          >
            Try again
          </button>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect } from "react";

import { Navbar } from "@/components/layout/Navbar";

import styles from "./page.module.css";
import stateStyles from "./error.module.css";

type BrowseErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function BrowseError({ error, reset }: BrowseErrorProps) {
  useEffect(() => {
    console.error("Browse page failed to load:", error);
  }, [error]);

  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <div className={stateStyles.wrapper}>
          <span aria-hidden="true" className={stateStyles.icon}>
            ⚠️
          </span>
          <h1 className={stateStyles.title}>Couldn&apos;t load resources</h1>
          <p className={stateStyles.description}>
            Something went wrong while loading the resource catalog. Please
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

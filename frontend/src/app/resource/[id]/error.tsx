"use client";

import Link from "next/link";
import { useEffect } from "react";

import { Navbar } from "@/components/layout/Navbar";

import styles from "./page.module.css";
import stateStyles from "./not-found.module.css";

export default function ResourceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Resource detail page failed to load:", error); }, [error]);
  return <div className={styles.page}><Navbar /><main className={styles.main}><div className={stateStyles.wrapper}><span aria-hidden="true" className={stateStyles.icon}>⚠️</span><h1 className={stateStyles.title}>Something went wrong</h1><p className={stateStyles.description}>We couldn&apos;t load this resource. Please try again.</p><div className={stateStyles.actionsRow}><button className={stateStyles.actionButton} onClick={reset} type="button">Try again</button><Link className={`${stateStyles.actionButton} ${stateStyles.secondaryButton}`} href="/browse">Back to Browse</Link></div></div></main></div>;
}
import { ArrowLeft, Compass } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Navbar } from "@/components/layout/Navbar";
import { GameOfLifeCanvas } from "@/components/shared/GameOfLifeCanvas";
import styles from "./notfound/not-found.module.css";

export const metadata: Metadata = {
  title: "404 — Page Not Found | Resource Hub",
  description:
    "The page or resource you requested could not be found in the Coding Club Resource Hub.",
};

export default function NotFound() {
  return (
    <div className={styles.page}>
      <GameOfLifeCanvas />
      <Navbar />

      <main className={styles.main}>
        <section aria-labelledby="not-found-heading" className={styles.card}>
          <h1 className={styles.heading} id="not-found-heading">
            404
          </h1>
          <h2 className={styles.title}>Page not found</h2>
          <p className={styles.description}>
            The resource or route you&apos;re looking for doesn&apos;t exist or
            may have been moved.
          </p>

          <div className={styles.actionsRow}>
            <Link className={styles.primaryButton} href="/home">
              <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.8} />
              Back to Home
            </Link>
            <Link className={styles.secondaryButton} href="/browse">
              <Compass aria-hidden="true" size={16} strokeWidth={1.8} />
              Browse Resources
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}


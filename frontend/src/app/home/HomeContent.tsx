"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ResourceCard } from "@/components/resources/ResourceCard";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type HomeContentProps = {
  userName?: string;
  savedResources: ResourceSummary[];
  recentResources: ResourceSummary[];
};

export function HomeContent({
  userName,
  savedResources,
  recentResources,
}: HomeContentProps) {
  const [searchQuery, setSearchQuery] = useState("");
  // Local-only save toggling until a real "toggle saved" API endpoint
  // exists. Seeded from the resources passed in from the server.
  const [saved, setSaved] = useState(savedResources);
  const [recent, setRecent] = useState(recentResources);

  function toggleSave(id: string) {
    setSaved((current) =>
      current.map((resource) =>
        resource.id === id
          ? { ...resource, savedByCurrentUser: !resource.savedByCurrentUser }
          : resource,
      ),
    );
    setRecent((current) =>
      current.map((resource) =>
        resource.id === id
          ? { ...resource, savedByCurrentUser: !resource.savedByCurrentUser }
          : resource,
      ),
    );
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // TODO: wire up to GET /api/resources/search once the endpoint exists
    // (see searchResources in src/lib/api.ts) — likely by routing to
    // /browse?q=... so results render on the Browse page.
  }

  const firstName = userName?.split(" ")[0];

  return (
    <div className={styles.page}>
      <Navbar />

      <main className={styles.main}>
        <section className={styles.hero}>
          <h1 className={styles.heading}>
            {firstName ? `Welcome back, ${firstName}` : "Welcome back"}
          </h1>
          <p className={styles.subheading}>
            Find notes, sheets, and project resources shared across the Coding
            Club.
          </p>
        </section>

        <form
          className={styles.searchForm}
          onSubmit={handleSearchSubmit}
          role="search"
        >
          <input
            aria-label="Search resources by title, author, or tag"
            className={styles.searchInput}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search resources by title, author, or tag..."
            type="search"
            value={searchQuery}
          />
          <button className={styles.searchButton} type="submit">
            Search
          </button>
        </form>

        <section aria-labelledby="saved-heading" className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle} id="saved-heading">
              Saved Resources
            </h2>
            <Link className={styles.viewAll} href="/saved">
              View all →
            </Link>
          </div>

          {saved.length > 0 ? (
            <div className={styles.grid}>
              {saved.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  onToggleSave={toggleSave}
                  {...resource}
                />
              ))}
            </div>
          ) : (
            <p className={styles.emptyState}>
              You haven&apos;t saved any resources yet.
            </p>
          )}
        </section>

        <section aria-labelledby="recent-heading" className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle} id="recent-heading">
              Recently Viewed
            </h2>
            <Link className={styles.viewAll} href="/recently-viewed">
              View all →
            </Link>
          </div>

          {recent.length > 0 ? (
            <div className={styles.grid}>
              {recent.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  onToggleSave={toggleSave}
                  {...resource}
                />
              ))}
            </div>
          ) : (
            <p className={styles.emptyState}>
              Resources you view will show up here.
            </p>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}

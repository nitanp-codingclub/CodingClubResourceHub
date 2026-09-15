"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { toggleSavedResource } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type HomeContentProps = {
  userName?: string;
  savedResources: ResourceSummary[];
  recentResources: ResourceSummary[];
};

type SortOption = "title-asc" | "title-desc";

const ALL_AUTHORS = "__all_authors__";
const ALL_TAGS = "__all_tags__";
const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "title-asc", label: "Title A → Z" },
  { value: "title-desc", label: "Title Z → A" },
];

export function HomeContent({
  userName,
  savedResources,
  recentResources,
}: HomeContentProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [saved, setSaved] = useState(savedResources);
  const [recent, setRecent] = useState(recentResources);
  const [authorFilter, setAuthorFilter] = useState(ALL_AUTHORS);
  const [tagFilter, setTagFilter] = useState(ALL_TAGS);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");

  async function toggleSave(id: string) {
    const allResources = [...saved, ...recent];
    const target = allResources.find((r) => r.id === id);
    if (!target) return;
    const nextSavedState = !target.savedByCurrentUser;

    const applyToggle = (resource: ResourceSummary) =>
      resource.id === id
        ? { ...resource, savedByCurrentUser: nextSavedState }
        : resource;

    // Optimistic update
    setSaved((current) => current.map(applyToggle));
    setRecent((current) => current.map(applyToggle));

    const result = await toggleSavedResource(id, nextSavedState);
    if (!result.success) {
      // Revert on failure
      const revert = (resource: ResourceSummary) =>
        resource.id === id
          ? { ...resource, savedByCurrentUser: !nextSavedState }
          : resource;
      setSaved((current) => current.map(revert));
      setRecent((current) => current.map(revert));
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const searchableResources = useMemo(
    () => [...saved, ...recent],
    [saved, recent],
  );
  const authors = useMemo(
    () =>
      Array.from(
        new Set(searchableResources.map((resource) => resource.author)),
      ).sort((a, b) => a.localeCompare(b)),
    [searchableResources],
  );
  const tags = useMemo(
    () =>
      Array.from(
        new Set(searchableResources.flatMap((resource) => resource.tags)),
      ).sort((a, b) => a.localeCompare(b)),
    [searchableResources],
  );
  const visibleSavedResources = useMemo(
    () =>
      filterResources(saved, normalizedQuery, authorFilter, tagFilter, sortBy),
    [saved, normalizedQuery, authorFilter, tagFilter, sortBy],
  );
  const visibleRecentResources = useMemo(
    () =>
      filterResources(recent, normalizedQuery, authorFilter, tagFilter, sortBy),
    [recent, normalizedQuery, authorFilter, tagFilter, sortBy],
  );
  const hasActiveFilters =
    normalizedQuery !== "" ||
    authorFilter !== ALL_AUTHORS ||
    tagFilter !== ALL_TAGS;
  const firstName = userName?.split(" ")[0];

  function resetFilters() {
    setSearchQuery("");
    setAuthorFilter(ALL_AUTHORS);
    setTagFilter(ALL_TAGS);
  }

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

        <div className={styles.toolbar}>
          <input
            aria-label="Search saved and recently viewed resources by title, author, or keyword"
            className={styles.searchInput}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search by title, author, or keyword..."
            type="search"
            value={searchQuery}
          />
          <div className={styles.filterGroup}>
            <select
              aria-label="Sort resources"
              className={styles.filterSelect}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
              value={sortBy}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by author"
              className={styles.filterSelect}
              onChange={(event) => setAuthorFilter(event.target.value)}
              value={authorFilter}
            >
              <option value={ALL_AUTHORS}>All authors</option>
              {authors.map((author) => (
                <option key={author} value={author}>
                  {author}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by tag"
              className={styles.filterSelect}
              onChange={(event) => setTagFilter(event.target.value)}
              value={tagFilter}
            >
              <option value={ALL_TAGS}>All tags</option>
              {tags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <ResourceSection
          emptyMessage={
            hasActiveFilters
              ? "No saved resources match your search."
              : "You haven't saved any resources yet."
          }
          heading="Saved Resources"
          href="/saved"
          onToggleSave={toggleSave}
          resources={visibleSavedResources}
        />
        <ResourceSection
          emptyMessage={
            hasActiveFilters
              ? "No recently viewed resources match your search."
              : "Resources you view will show up here."
          }
          heading="Recently Viewed"
          href="/recently-viewed"
          onToggleSave={toggleSave}
          resources={visibleRecentResources}
        />
      </main>
      <Footer />
    </div>
  );
}

function filterResources(
  resources: ResourceSummary[],
  query: string,
  authorFilter: string,
  tagFilter: string,
  sortBy: SortOption,
) {
  return resources
    .filter(
      (resource) =>
        (query === "" ||
          resource.title.toLowerCase().includes(query) ||
          resource.author.toLowerCase().includes(query) ||
          resource.tags.some((tag) => tag.toLowerCase().includes(query))) &&
        (authorFilter === ALL_AUTHORS || resource.author === authorFilter) &&
        (tagFilter === ALL_TAGS || resource.tags.includes(tagFilter)),
    )
    .sort((a, b) =>
      sortBy === "title-asc"
        ? a.title.localeCompare(b.title)
        : b.title.localeCompare(a.title),
    );
}

type ResourceSectionProps = {
  emptyMessage: string;
  heading: string;
  href: string;
  onToggleSave: (id: string) => void;
  resources: ResourceSummary[];
};

function ResourceSection({
  emptyMessage,
  heading,
  href,
  onToggleSave,
  resources,
}: ResourceSectionProps) {
  const headingId = `${heading.toLowerCase().replaceAll(" ", "-")}-heading`;
  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle} id={headingId}>
          {heading}
        </h2>
        <Link className={styles.viewAll} href={href}>
          View all →
        </Link>
      </div>
      {resources.length > 0 ? (
        <div className={styles.grid}>
          {resources.map((resource) => (
            <ResourceCard
              key={resource.id}
              onToggleSave={onToggleSave}
              {...resource}
            />
          ))}
        </div>
      ) : (
        <p className={styles.emptyState}>{emptyMessage}</p>
      )}
    </section>
  );
}

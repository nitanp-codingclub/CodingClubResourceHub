"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { toggleSavedResource } from "@/lib/api";
import type { ResourceSummary } from "@/types/resource";
import styles from "./page.module.css";

type SortOption = "title-asc" | "title-desc";
const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "title-asc", label: "Title A → Z" },
  { value: "title-desc", label: "Title Z → A" },
];
const ALL_AUTHORS = "__all_authors__";
const ALL_TAGS = "__all_tags__";

type HomeContentProps = {
  userName?: string;
  initialResources: ResourceSummary[];
  savedResources: ResourceSummary[];
  recentResources: ResourceSummary[];
};

export function HomeContent({
  userName,
  initialResources,
  savedResources,
  recentResources,
}: HomeContentProps) {
  const [resources, setResources] = useState(initialResources);
  const [saved, setSaved] = useState(savedResources);
  const [recent, setRecent] = useState(recentResources);
  const [searchQuery, setSearchQuery] = useState("");
  const [authorFilter, setAuthorFilter] = useState(ALL_AUTHORS);
  const [tagFilter, setTagFilter] = useState(ALL_TAGS);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");

  const authors = useMemo(
    () =>
      Array.from(new Set(resources.map((resource) => resource.author))).sort(
        (a, b) => a.localeCompare(b),
      ),
    [resources],
  );
  const tags = useMemo(
    () =>
      Array.from(new Set(resources.flatMap((resource) => resource.tags))).sort(
        (a, b) => a.localeCompare(b),
      ),
    [resources],
  );
  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    authorFilter !== ALL_AUTHORS ||
    tagFilter !== ALL_TAGS;
  const visibleResources = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return resources
      .filter((resource) => {
        const matchesQuery =
          query === "" ||
          resource.title.toLowerCase().includes(query) ||
          resource.author.toLowerCase().includes(query) ||
          resource.tags.some((tag) => tag.toLowerCase().includes(query));
        return (
          matchesQuery &&
          (authorFilter === ALL_AUTHORS || resource.author === authorFilter) &&
          (tagFilter === ALL_TAGS || resource.tags.includes(tagFilter))
        );
      })
      .sort((a, b) =>
        sortBy === "title-asc"
          ? a.title.localeCompare(b.title)
          : b.title.localeCompare(a.title),
      );
  }, [resources, searchQuery, authorFilter, tagFilter, sortBy]);

  function updateSavedState(id: string) {
    const update = (resource: ResourceSummary) =>
      resource.id === id
        ? { ...resource, savedByCurrentUser: !resource.savedByCurrentUser }
        : resource;
    setResources((current) => current.map(update));
    setSaved((current) => current.map(update));
    setRecent((current) => current.map(update));
  }
  function resetFilters() {
    setSearchQuery("");
    setAuthorFilter(ALL_AUTHORS);
    setTagFilter(ALL_TAGS);
  }
  async function handleToggleSave(id: string) {
    const target = resources.find((resource) => resource.id === id);
    if (!target) return;
    const nextSavedState = !target.savedByCurrentUser;
    updateSavedState(id);
    const result = await toggleSavedResource(id, nextSavedState);
    if (!result.success) updateSavedState(id);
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
        <search className={styles.toolbar}>
          <input
            aria-label="Search resources by title, author, or keyword"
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
        </search>
        {hasActiveFilters ? (
          <section
            aria-labelledby="search-results-heading"
            className={styles.section}
          >
            <h2 className={styles.sectionTitle} id="search-results-heading">
              Search Results
            </h2>
            {visibleResources.length > 0 ? (
              <div className={styles.resultsGrid}>
                {visibleResources.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    onToggleSave={handleToggleSave}
                    {...resource}
                  />
                ))}
              </div>
            ) : (
              <div className={styles.searchEmptyState}>
                <p className={styles.emptyTitle}>No resources found</p>
                <p className={styles.emptyHint}>
                  Try changing your search or filters.
                </p>
                <button
                  className={styles.resetButton}
                  onClick={resetFilters}
                  type="button"
                >
                  Clear filters
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            <ResourceSection
              emptyMessage="You haven't saved any resources yet."
              heading="Saved Resources"
              id="saved-heading"
              onToggleSave={handleToggleSave}
              resources={saved}
              viewAllHref="/saved"
            />
            <ResourceSection
              emptyMessage="Resources you view will show up here."
              heading="Recently Viewed"
              id="recent-heading"
              onToggleSave={handleToggleSave}
              resources={recent}
              viewAllHref="/recently-viewed"
            />
          </>
        )}
      </main>
    </div>
  );
}

type ResourceSectionProps = {
  heading: string;
  id: string;
  resources: ResourceSummary[];
  emptyMessage: string;
  viewAllHref: string;
  onToggleSave: (id: string) => void;
};
function ResourceSection({
  heading,
  id,
  resources,
  emptyMessage,
  viewAllHref,
  onToggleSave,
}: ResourceSectionProps) {
  return (
    <section aria-labelledby={id} className={styles.section}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle} id={id}>
          {heading}
        </h2>
        <Link className={styles.viewAll} href={viewAllHref}>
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

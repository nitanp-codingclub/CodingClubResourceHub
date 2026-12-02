"use client";

import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { ResourceCard } from "@/components/resources/ResourceCard";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { TagMultiSelect } from "@/components/resources/TagMultiSelect";
import { useSavedResources } from "@/lib/saved-resources";
import { useResourceDelete } from "@/lib/useResourceDelete";
import type { ResourceSummary } from "@/types/resource";

import styles from "./page.module.css";

type HomeContentProps = {
  userName?: string;
  savedResources: ResourceSummary[];
  recentResources: ResourceSummary[];
  hasMoreSaved?: boolean;
  hasMoreRecent?: boolean;
};

type SortOption = "title-asc" | "title-desc";

const ALL_AUTHORS = "__all_authors__";
const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "title-asc", label: "Title A to Z" },
  { value: "title-desc", label: "Title Z to A" },
];

export function HomeContent({
  userName,
  savedResources,
  recentResources,
  hasMoreSaved = false,
  hasMoreRecent = false,
}: HomeContentProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const { isSavePending, mergeSavedList, toggleSaved, withSavedState } =
    useSavedResources();
  const {
    deletingId,
    statusMessage,
    dismissStatus,
    requestDelete,
    dialogProps,
  } = useResourceDelete();
  const saved = useMemo(
    () => mergeSavedList(savedResources),
    [mergeSavedList, savedResources],
  );
  const recent = useMemo(
    () => withSavedState(recentResources),
    [withSavedState, recentResources],
  );
  const [authorFilter, setAuthorFilter] = useState(ALL_AUTHORS);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("title-asc");

  function toggleSave(id: string) {
    const target = [...saved, ...recent].find((resource) => resource.id === id);
    if (target) void toggleSaved(target);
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
      filterResources(
        saved,
        normalizedQuery,
        authorFilter,
        selectedTags,
        sortBy,
      ),
    [saved, normalizedQuery, authorFilter, selectedTags, sortBy],
  );
  const visibleRecentResources = useMemo(
    () =>
      filterResources(
        recent,
        normalizedQuery,
        authorFilter,
        selectedTags,
        sortBy,
      ),
    [recent, normalizedQuery, authorFilter, selectedTags, sortBy],
  );
  const hasActiveFilters =
    normalizedQuery !== "" ||
    authorFilter !== ALL_AUTHORS ||
    selectedTags.length > 0;
  const firstName = userName?.split(" ")[0];

  function resetFilters() {
    setSearchQuery("");
    setAuthorFilter(ALL_AUTHORS);
    setSelectedTags([]);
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

        <ResourceStatusBanner
          message={statusMessage}
          onDismiss={dismissStatus}
        />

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
            <TagMultiSelect
              onChange={setSelectedTags}
              selected={selectedTags}
              tags={tags}
            />
            {hasActiveFilters && (
              <button
                className={styles.resetButton}
                onClick={resetFilters}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={15} strokeWidth={1.8} />{" "}
                Reset
              </button>
            )}
          </div>
        </div>

        <ResourceSection
          deletingId={deletingId}
          emptyMessage={
            hasActiveFilters
              ? "No saved resources match your search."
              : "You haven't saved any resources yet."
          }
          hasMore={hasMoreSaved}
          heading="Saved Resources"
          href="/saved"
          isSavePending={isSavePending}
          onDelete={requestDelete}
          onToggleSave={toggleSave}
          resources={visibleSavedResources}
        />
        <ResourceSection
          deletingId={deletingId}
          emptyMessage={
            hasActiveFilters
              ? "No recently viewed resources match your search."
              : "Resources you view will show up here."
          }
          hasMore={hasMoreRecent}
          heading="Recently Viewed"
          href="/recently-viewed"
          isSavePending={isSavePending}
          onDelete={requestDelete}
          onToggleSave={toggleSave}
          resources={visibleRecentResources}
        />
      </main>
      <Footer />
      <DeleteResourceDialog {...dialogProps} />
    </div>
  );
}

function filterResources(
  resources: ResourceSummary[],
  query: string,
  authorFilter: string,
  selectedTags: string[],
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
        selectedTags.every((tag) => resource.tags.includes(tag)),
    )
    .sort((a, b) =>
      sortBy === "title-asc"
        ? a.title.localeCompare(b.title)
        : b.title.localeCompare(a.title),
    );
}

type ResourceSectionProps = {
  deletingId: string | null;
  emptyMessage: string;
  hasMore?: boolean;
  heading: string;
  href: string;
  isSavePending: (id: string) => boolean;
  onDelete: (id: string, title?: string) => void;
  onToggleSave: (id: string) => void;
  resources: ResourceSummary[];
};

function ResourceSection({
  deletingId,
  emptyMessage,
  hasMore = false,
  heading,
  href,
  isSavePending,
  onDelete,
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
          {hasMore ? "View all (showing latest)" : "View all"}{" "}
          <ArrowRight aria-hidden="true" size={15} strokeWidth={1.8} />
        </Link>
      </div>
      {resources.length > 0 ? (
        <div className={styles.grid}>
          {resources.map((resource) => (
            <ResourceCard
              isDeleting={deletingId === resource.id}
              isSavePending={isSavePending(resource.id)}
              key={resource.id}
              onDelete={(resourceId) => onDelete(resourceId, resource.title)}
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

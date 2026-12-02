"use client";

import { Download, Edit3, Folder, Info, Trash2, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { Breadcrumb } from "@/components/resources/Breadcrumb";
import { DeleteResourceDialog } from "@/components/resources/DeleteResourceDialog";
import { EditResourceModal } from "@/components/resources/EditResourceModal";
import { ResourceFileItem } from "@/components/resources/ResourceFileItem";
import { ResourceStatusBanner } from "@/components/resources/ResourceStatusBanner";
import { BookmarkIcon } from "@/components/ui/Icons";
import { updateResource } from "@/lib/api";
import { loadFilePreview } from "@/lib/filePreview";
import { useSavedResources } from "@/lib/saved-resources";
import { useResourceDelete } from "@/lib/useResourceDelete";
import {
  formatRelativeDate,
  formatViewCount,
  getBrowserPreviewKind,
  getInitials,
  isBrowserOpenableFile,
} from "@/lib/utils";
import type { ResourceDetail, ResourceFile } from "@/types/resource";

import styles from "./page.module.css";

type ActivePreviewState =
  | { fileId: string; status: "loading" }
  | { fileId: string; status: "ready" }
  | {
      fileId: string;
      status: "text";
      content: string;
      truncated: boolean;
    }
  | { fileId: string; status: "error" };

export function ResourceDetailContent({
  resource,
  isOwner = false,
  canModerate = false,
}: {
  resource: ResourceDetail;
  isOwner?: boolean;
  canModerate?: boolean;
}) {
  const canManage = isOwner || canModerate;
  const router = useRouter();
  const [title, setTitle] = useState(resource.title);
  const [tags, setTags] = useState(resource.tags ?? []);
  const [files, setFiles] = useState(resource.files ?? []);
  const [links, setLinks] = useState(resource.links ?? []);
  const [updatedAt, setUpdatedAt] = useState(resource.updatedAt);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(
    () =>
      (resource.files ?? []).find((file) => isBrowserOpenableFile(file.name))
        ?.id ?? null,
  );
  const [failedPreviewFileId, setFailedPreviewFileId] = useState<string | null>(
    null,
  );
  const [previewState, setPreviewState] = useState<ActivePreviewState | null>(
    null,
  );
  const { isSaved: isResourceSaved, toggleSaved } = useSavedResources();
  const isSaved = isResourceSaved(resource.id, resource.savedByCurrentUser);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const handleResourceDeleted = useCallback(() => {
    router.push("/uploaded");
  }, [router]);
  const {
    isDeleting,
    statusMessage,
    dismissStatus,
    requestDelete,
    dialogProps,
  } = useResourceDelete({
    onDeleted: handleResourceDeleted,
  });

  const relativeDate = formatRelativeDate(resource.createdAt);
  const viewCount = formatViewCount(resource.views);
  const metaParts = [
    `by ${resource.author}`,
    relativeDate ? `added ${relativeDate}` : null,
    viewCount,
  ].filter(Boolean);
  const selectedFile = files.find((file) => file.id === selectedFileId) ?? null;

  useEffect(() => {
    setUpdatedAt(resource.updatedAt);
  }, [resource.updatedAt]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewState(null);
      return;
    }

    const previewKind = getBrowserPreviewKind(selectedFile.name);
    if (previewKind !== "pdf" && previewKind !== "text") {
      setPreviewState(null);
      return;
    }

    const controller = new AbortController();
    setPreviewState({ fileId: selectedFile.id, status: "loading" });

    void loadFilePreview(selectedFile.url, previewKind, controller.signal).then(
      (result) => {
        if (controller.signal.aborted || result.status === "aborted") {
          return;
        }
        if (result.status === "error") {
          setFailedPreviewFileId(selectedFile.id);
          setPreviewState({ fileId: selectedFile.id, status: "error" });
          return;
        }
        if (result.status === "ready") {
          setPreviewState({ fileId: selectedFile.id, status: "ready" });
          return;
        }
        setPreviewState({
          fileId: selectedFile.id,
          status: "text",
          content: result.content,
          truncated: result.truncated,
        });
      },
    );

    return () => {
      controller.abort();
    };
  }, [selectedFile]);

  function renderPreviewBody(file: ResourceFile) {
    const previewKind = getBrowserPreviewKind(file.name);
    const currentPreview =
      previewState?.fileId === file.id ? previewState : null;
    const isLoadFailed =
      failedPreviewFileId === file.id || currentPreview?.status === "error";

    if (isLoadFailed || previewKind === null) {
      return (
        <div className={styles.previewUnavailable}>
          <p className={styles.previewUnavailableTitle}>
            {isLoadFailed
              ? `Unable to load preview for ${file.name}.`
              : "Preview not available for this file type"}
          </p>
          <p className={styles.previewUnavailableHint}>
            {isLoadFailed
              ? "You can try downloading the file instead."
              : `${file.name} cannot be previewed in the browser.`}
          </p>
          <a
            className={styles.previewFallbackAction}
            download={file.name}
            href={file.url}
          >
            <Download aria-hidden="true" size={16} strokeWidth={1.8} />
            Download {file.name}
          </a>
        </div>
      );
    }

    if (previewKind === "pdf") {
      if (!currentPreview || currentPreview.status === "loading") {
        return <div className={styles.previewFallback}>Loading preview...</div>;
      }
      return (
        <object
          aria-label={`Preview of ${file.name}`}
          className={styles.previewObject}
          data={file.url}
          key={file.id}
          type="application/pdf"
        >
          <p className={styles.previewFallback}>
            Preview isn&apos;t available yet.{" "}
            <a href={file.url} rel="noopener noreferrer" target="_blank">
              Open {file.name}
            </a>
          </p>
        </object>
      );
    }

    if (previewKind === "image") {
      return (
        <div className={styles.previewImageWrapper}>
          <Image
            alt={`Preview of ${file.name}`}
            className={styles.previewImage}
            fill
            key={file.id}
            onError={() => setFailedPreviewFileId(file.id)}
            sizes="(max-width: 900px) 100vw, 760px"
            src={file.url}
            unoptimized
          />
        </div>
      );
    }

    if (!currentPreview || currentPreview.status !== "text") {
      return <div className={styles.previewFallback}>Loading preview...</div>;
    }

    return (
      <div className={styles.previewTextContainer}>
        <pre className={styles.previewText}>{currentPreview.content}</pre>
        {currentPreview.truncated && (
          <p className={styles.previewTruncatedNote}>
            Preview truncated to the first 512 KB. Download the file to view all
            contents.
          </p>
        )}
      </div>
    );
  }

  async function handleToggleSave() {
    setIsSaving(true);
    await toggleSaved({
      id: resource.id,
      title,
      author: resource.author,
      fileTypes: files.map((file) => file.type),
      tags,
      savedByCurrentUser: isSaved,
    });
    setIsSaving(false);
  }

  return (
    <div className={styles.page}>
      <Navbar />
      <main className={styles.main}>
        <Breadcrumb
          items={[{ label: "Browse", href: "/browse" }, { label: title }]}
        />

        <ResourceStatusBanner
          message={statusMessage}
          onDismiss={dismissStatus}
        />

        {noticeMessage && (
          <output className={styles.noticeBanner}>
            <div className={styles.noticeContent}>
              <Info aria-hidden="true" size={17} strokeWidth={1.8} />
              <span>{noticeMessage}</span>
            </div>
            <button
              aria-label="Dismiss notice"
              className={styles.noticeDismiss}
              onClick={() => setNoticeMessage(null)}
              type="button"
            >
              <X aria-hidden="true" size={17} strokeWidth={1.8} />
            </button>
          </output>
        )}

        <header className={styles.header}>
          <h1 className={styles.title}>
            <span aria-hidden="true" className={styles.titleIcon}>
              <Folder aria-hidden="true" size={22} strokeWidth={1.8} />
            </span>
            {title}
            {isOwner && (
              <span
                className={styles.ownerBadge}
                title="You uploaded this resource"
              >
                Owner
              </span>
            )}
          </h1>
          <p className={styles.meta}>{metaParts.join("  •  ")}</p>
        </header>

        <div className={styles.layout}>
          <div className={styles.mainColumn}>
            <section
              aria-labelledby="consists-of-heading"
              className={styles.section}
              id="consists-of"
            >
              <h2 className={styles.sectionTitle} id="consists-of-heading">
                Consists Of
              </h2>
              {files.length === 0 && links.length === 0 ? (
                <p className={styles.emptyState}>
                  This resource doesn&apos;t have any files or links yet.
                </p>
              ) : (
                <div className={styles.fileList}>
                  {files.map((file) => (
                    <ResourceFileItem
                      isSelected={file.id === selectedFile?.id}
                      key={file.id}
                      label={file.name}
                      onSelect={() => {
                        setFailedPreviewFileId(null);
                        setSelectedFileId(file.id);
                      }}
                      size={file.size}
                      type={file.type}
                      url={file.url}
                    />
                  ))}
                  {links.map((link) => (
                    <ResourceFileItem
                      key={link.id}
                      label={link.title}
                      type="link"
                      url={link.url}
                      verificationStatus={link.verificationStatus}
                    />
                  ))}
                </div>
              )}
            </section>

            {selectedFile && (
              <section
                aria-labelledby="preview-heading"
                className={styles.section}
              >
                <div className={styles.previewHeader}>
                  <h2 className={styles.sectionTitle} id="preview-heading">
                    File Preview
                  </h2>
                  <span
                    className={styles.previewFileName}
                    title={selectedFile.name}
                  >
                    {selectedFile.name}
                  </span>
                </div>
                <div className={styles.previewFrame}>
                  {renderPreviewBody(selectedFile)}
                </div>
              </section>
            )}

            <section aria-labelledby="tags-heading" className={styles.section}>
              <h2 className={styles.sectionTitle} id="tags-heading">
                Tags
              </h2>
              {tags.length > 0 ? (
                <div className={styles.tagRow}>
                  {tags.map((tag) => (
                    <span className={styles.tag} key={tag}>
                      {tag}
                    </span>
                  ))}
                </div>
              ) : (
                <p className={styles.emptyState}>No tags added.</p>
              )}
            </section>
          </div>

          <aside className={styles.sidebar}>
            <section aria-labelledby="actions-heading" className={styles.card}>
              <h2 className={styles.cardTitle} id="actions-heading">
                Actions
              </h2>
              <div className={styles.actionsList}>
                {files.length > 0 && (
                  <a
                    className={styles.primaryAction}
                    download
                    href={`/api/resources/${resource.id}/download`}
                  >
                    <Download aria-hidden="true" size={17} strokeWidth={1.8} />
                    Download zip
                  </a>
                )}
                <button
                  aria-pressed={isSaved}
                  className={`${styles.secondaryAction} ${isSaved ? styles.secondaryActionActive : ""}`}
                  disabled={isSaving}
                  onClick={handleToggleSave}
                  type="button"
                >
                  <BookmarkIcon active={isSaved} />
                  {isSaved ? "Saved" : "Save"}
                </button>
                {canManage && (
                  <>
                    <button
                      className={styles.secondaryAction}
                      disabled={isDeleting}
                      onClick={() => setIsEditModalOpen(true)}
                      type="button"
                    >
                      <Edit3 aria-hidden="true" size={17} strokeWidth={1.8} />{" "}
                      Edit
                    </button>
                    <button
                      className={`${styles.secondaryAction} ${styles.dangerAction}`}
                      disabled={isDeleting}
                      onClick={() => requestDelete(resource.id, title)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={17} strokeWidth={1.8} />{" "}
                      {isDeleting ? "Deleting..." : "Delete"}
                    </button>
                  </>
                )}
              </div>
            </section>

            <section aria-labelledby="uploader-heading" className={styles.card}>
              <h2 className={styles.cardTitle} id="uploader-heading">
                Uploaded by
              </h2>
              <div className={styles.uploaderRow}>
                <span aria-hidden="true" className={styles.avatar}>
                  {getInitials(resource.uploader.name)}
                </span>
                <div className={styles.uploaderInfo}>
                  <span className={styles.uploaderName}>
                    {resource.uploader.name}
                  </span>
                  {resource.uploader.role && (
                    <span className={styles.uploaderRole}>
                      {resource.uploader.role}
                    </span>
                  )}
                </div>
              </div>
            </section>
          </aside>
        </div>
      </main>

      <Footer />

      {canManage && <DeleteResourceDialog {...dialogProps} />}

      {canManage && (
        <EditResourceModal
          initialFiles={files}
          initialLinks={links}
          initialTags={tags}
          initialTitle={title}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onSave={async (newTitle, newTags, newFiles, newLinks) => {
            const result = await updateResource(resource.id, {
              title: newTitle,
              tags: newTags,
              files: newFiles,
              links: newLinks,
              expectedUpdatedAt: updatedAt,
            });

            if (result.success) {
              const nextFiles = result.data?.files ?? newFiles;
              setTitle(result.data?.title ?? newTitle);
              setTags(result.data?.tags ?? newTags);
              setFiles(nextFiles);
              setLinks(result.data?.links ?? newLinks);
              if (result.data?.updatedAt) {
                setUpdatedAt(result.data.updatedAt);
              }
              setFailedPreviewFileId(null);
              setSelectedFileId((currentId) => {
                if (
                  currentId &&
                  nextFiles.some((file) => file.id === currentId)
                ) {
                  return currentId;
                }
                return (
                  nextFiles.find((file) => isBrowserOpenableFile(file.name))
                    ?.id ?? null
                );
              });
              setIsEditModalOpen(false);
              setNoticeMessage("Resource details updated successfully.");
              router.refresh();
              return { success: true };
            }

            return {
              success: false,
              error:
                result.error ?? "Failed to update resource. Please try again.",
            };
          }}
        />
      )}
    </div>
  );
}

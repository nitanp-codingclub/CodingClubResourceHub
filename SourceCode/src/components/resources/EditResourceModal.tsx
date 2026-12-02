"use client";

import { Edit3, Link2, Upload, X } from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { FileTypeIcon } from "@/components/ui/Icons";
import { verifyLinkWithSafeBrowsing } from "@/lib/safeBrowsing";
import {
  ALLOWED_EXTENSION_NAMES,
  ALLOWED_UPLOAD_EXTENSIONS,
  extractSanitizedBaseName,
  getNormalizedFileExtension,
  MAX_FILE_SIZE_BYTES,
  MAX_FILE_SIZE_MB,
  MAX_FILENAME_LENGTH,
  MAX_FILES_PER_RESOURCE,
  MAX_LINKS_PER_RESOURCE,
  MAX_TAG_LENGTH,
  MAX_TAGS_COUNT,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_UPLOAD_BYTES,
  MAX_TOTAL_UPLOAD_MB,
  MAX_URL_LENGTH,
} from "@/lib/uploadRules";
import { isDuplicateUrl } from "@/lib/url";
import {
  formatFileSize,
  getFriendlyFileType,
  toResourceFileType,
} from "@/lib/utils";
import type { ResourceExternalLink, ResourceFile } from "@/types/resource";

import styles from "./EditResourceModal.module.css";

const ALLOWED_EXTENSIONS = ALLOWED_EXTENSION_NAMES;

function getExtension(fileName: string) {
  const ext = getNormalizedFileExtension(fileName);
  return ext ? ext.slice(1) : "";
}

function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

type EditResourceModalProps = {
  isOpen: boolean;
  onClose: () => void;
  initialTitle: string;
  initialTags: string[];
  initialFiles: ResourceFile[];
  initialLinks: ResourceExternalLink[];
  onSave: (
    updatedTitle: string,
    updatedTags: string[],
    updatedFiles: ResourceFile[],
    updatedLinks: ResourceExternalLink[],
  ) => Promise<{ success: boolean; error?: string }>;
};

export function EditResourceModal({
  isOpen,
  onClose,
  initialTitle,
  initialTags,
  initialFiles,
  initialLinks,
  onSave,
}: EditResourceModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [tags, setTags] = useState<string[]>(initialTags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [files, setFiles] = useState<ResourceFile[]>(initialFiles ?? []);
  const [links, setLinks] = useState<ResourceExternalLink[]>(
    initialLinks ?? [],
  );
  const [linkDraft, setLinkDraft] = useState("");

  const [titleError, setTitleError] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isVerifyingLink, setIsVerifyingLink] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const saveInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const isBusy = isSaving || isVerifyingLink;
  const titleId = useId();
  const tagsId = useId();
  const linkId = useId();

  const revokeAllBlobUrls = useCallback(() => {
    for (const url of blobUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    blobUrlsRef.current.clear();
  }, []);

  // Reset local state when opened with initial values, and clean up blob URLs on close/unmount
  useEffect(() => {
    if (isOpen) {
      revokeAllBlobUrls();
      setTitle(initialTitle);
      setTags([...(initialTags ?? [])]);
      setTagDraft("");
      setFiles([...(initialFiles ?? [])]);
      setLinks([...(initialLinks ?? [])]);
      setLinkDraft("");
      setTitleError(null);
      setTagError(null);
      setFileError(null);
      setLinkError(null);
      setLinkNotice(null);
      setSubmitError(null);
      saveInFlightRef.current = false;
      verifyInFlightRef.current = false;
      setIsSaving(false);
      setIsVerifyingLink(false);
    } else {
      revokeAllBlobUrls();
    }

    return () => {
      revokeAllBlobUrls();
    };
  }, [
    isOpen,
    initialTitle,
    initialTags,
    initialFiles,
    initialLinks,
    revokeAllBlobUrls,
  ]);

  // Trap Escape and focus first input
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    const timer = setTimeout(() => {
      titleInputRef.current?.focus();
    }, 50);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      clearTimeout(timer);
    };
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  // --- Tag handlers ---
  function addTag(rawValue: string) {
    const value = rawValue.trim().replace(/,+$/, "");
    if (!value) return;

    if (value.length > MAX_TAG_LENGTH) {
      setTagError(`Each tag must be at most ${MAX_TAG_LENGTH} characters.`);
      return;
    }

    if (tags.some((tag) => tag.toLowerCase() === value.toLowerCase())) {
      setTagDraft("");
      setTagError(null);
      return;
    }

    if (tags.length >= MAX_TAGS_COUNT) {
      setTagError(`You can add at most ${MAX_TAGS_COUNT} tags.`);
      return;
    }

    setTags((current) => [...current, value]);
    setTagDraft("");
    setTagError(null);
  }

  function handleTagKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTag(tagDraft);
    } else if (
      event.key === "Backspace" &&
      tagDraft === "" &&
      tags.length > 0
    ) {
      setTags((current) => current.slice(0, -1));
    }
  }

  function removeTag(tagToRemove: string) {
    setTags((current) => current.filter((tag) => tag !== tagToRemove));
    setTagError(null);
  }

  // --- File handlers ---
  function validateAndAddFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    const accepted: ResourceFile[] = [];
    let rejectionReason: string | null = null;
    let totalResourceBytes = files.reduce(
      (sum, item) =>
        sum + (item.fileObject ? item.fileObject.size : (item.size ?? 0)),
      0,
    );

    for (const file of incoming) {
      const sanitizedName = extractSanitizedBaseName(file.name);
      const ext = getExtension(file.name);
      const isAllowedType = ALLOWED_EXTENSIONS.includes(ext);
      const isAllowedSize = file.size <= MAX_FILE_SIZE_BYTES;

      if (!sanitizedName || sanitizedName.length > MAX_FILENAME_LENGTH) {
        rejectionReason = `File name "${file.name}" must be 1-${MAX_FILENAME_LENGTH} characters.`;
        continue;
      }
      if (!isAllowedType) {
        rejectionReason = `"${file.name}" isn't a supported file type.`;
        continue;
      }
      if (file.size === 0) {
        rejectionReason = `"${file.name}" is empty (0 bytes) and cannot be uploaded.`;
        continue;
      }
      if (!isAllowedSize) {
        rejectionReason = `"${file.name}" is larger than ${MAX_FILE_SIZE_MB}MB.`;
        continue;
      }
      if (files.length + accepted.length >= MAX_FILES_PER_RESOURCE) {
        rejectionReason = `A resource can have at most ${MAX_FILES_PER_RESOURCE} files.`;
        continue;
      }
      if (totalResourceBytes + file.size > MAX_TOTAL_UPLOAD_BYTES) {
        rejectionReason = `Total upload size cannot exceed ${MAX_TOTAL_UPLOAD_MB}MB.`;
        continue;
      }

      totalResourceBytes += file.size;
      const friendlyType = getFriendlyFileType(file.type || ext, file.name);
      const resourceType = toResourceFileType(friendlyType);
      const objectUrl = URL.createObjectURL(file);
      blobUrlsRef.current.add(objectUrl);

      accepted.push({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        type: resourceType,
        url: objectUrl,
        fileObject: file,
      });
    }

    if (accepted.length > 0) {
      setFiles((current) => [...current, ...accepted]);
    }
    setFileError(rejectionReason);
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files && event.target.files.length > 0) {
      validateAndAddFiles(event.target.files);
    }
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDraggingOver(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      validateAndAddFiles(event.dataTransfer.files);
    }
  }

  function removeFile(fileIdToRemove: string) {
    setFiles((current) => {
      const removed = current.find((file) => file.id === fileIdToRemove);
      if (removed && blobUrlsRef.current.has(removed.url)) {
        URL.revokeObjectURL(removed.url);
        blobUrlsRef.current.delete(removed.url);
      }
      return current.filter((file) => file.id !== fileIdToRemove);
    });
    setFileError(null);
  }

  // --- Link handlers ---
  async function addLink() {
    const value = linkDraft.trim();
    if (!value || verifyInFlightRef.current || saveInFlightRef.current) return;

    if (links.length >= MAX_LINKS_PER_RESOURCE) {
      setLinkError(`You can add at most ${MAX_LINKS_PER_RESOURCE} links.`);
      return;
    }

    if (value.length > MAX_URL_LENGTH) {
      setLinkError(`URL must be at most ${MAX_URL_LENGTH} characters.`);
      return;
    }

    if (!isValidUrl(value)) {
      setLinkError("Enter a full URL, e.g. https://example.com");
      return;
    }

    if (
      isDuplicateUrl(
        links.map((link) => link.url),
        value,
      )
    ) {
      setLinkError("This link has already been added.");
      return;
    }

    verifyInFlightRef.current = true;
    setLinkError(null);
    setLinkNotice(null);
    setIsVerifyingLink(true);

    try {
      const safety = await verifyLinkWithSafeBrowsing(value);
      if (!isOpenRef.current) return;

      if (!safety.safe && !safety.outage) {
        setLinkError(safety.error ?? "This URL could not be verified as safe.");
        return;
      }

      setLinks((current) => [
        ...current,
        { id: crypto.randomUUID(), title: value, url: value },
      ]);
      setLinkDraft("");
      setLinkError(null);
      setFileError(null);
      setLinkNotice(
        safety.outage
          ? "Safe Browsing is temporarily unavailable; link added as unverified."
          : null,
      );
    } finally {
      verifyInFlightRef.current = false;
      if (isOpenRef.current) {
        setIsVerifyingLink(false);
      }
    }
  }

  function removeLink(linkIdToRemove: string) {
    setLinks((current) => current.filter((link) => link.id !== linkIdToRemove));
    setLinkNotice(null);
  }

  // --- Submit handler ---
  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (saveInFlightRef.current || verifyInFlightRef.current) return;
    setSubmitError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setTitleError("Resource title cannot be empty.");
      titleInputRef.current?.focus();
      return;
    }
    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setTitleError(`Title must be at most ${MAX_TITLE_LENGTH} characters.`);
      titleInputRef.current?.focus();
      return;
    }

    const pendingLink = linkDraft.trim();
    if (pendingLink) {
      if (pendingLink.length > MAX_URL_LENGTH) {
        setLinkError(`URL must be at most ${MAX_URL_LENGTH} characters.`);
        return;
      }
      if (!isValidUrl(pendingLink)) {
        setLinkError("Enter a full URL, e.g. https://example.com");
        return;
      }
      if (
        isDuplicateUrl(
          links.map((link) => link.url),
          pendingLink,
        )
      ) {
        setLinkError("This link has already been added.");
        return;
      }
      if (links.length >= MAX_LINKS_PER_RESOURCE) {
        setLinkError(`You can add at most ${MAX_LINKS_PER_RESOURCE} links.`);
        return;
      }
    }

    if (files.length === 0 && links.length === 0 && !pendingLink) {
      setFileError(
        "A resource must contain at least one file or external link.",
      );
      return;
    }

    // Commit any uncommitted tag draft
    const finalTags = [...tags];
    const pendingTag = tagDraft.trim().replace(/,+$/, "");
    if (pendingTag) {
      if (pendingTag.length > MAX_TAG_LENGTH) {
        setTagError(`Each tag must be at most ${MAX_TAG_LENGTH} characters.`);
        return;
      }
      if (
        !finalTags.some((tag) => tag.toLowerCase() === pendingTag.toLowerCase())
      ) {
        if (finalTags.length >= MAX_TAGS_COUNT) {
          setTagError(`You can add at most ${MAX_TAGS_COUNT} tags.`);
          return;
        }
        finalTags.push(pendingTag);
      }
    }

    setFileError(null);
    saveInFlightRef.current = true;
    setIsSaving(true);

    try {
      // Verify and commit any uncommitted link draft
      const finalLinks = [...links];
      if (pendingLink) {
        const safety = await verifyLinkWithSafeBrowsing(pendingLink);
        if (!isOpenRef.current) return;
        if (!safety.safe && !safety.outage) {
          setLinkError(
            safety.error ?? "This URL could not be verified as safe.",
          );
          return;
        }
        finalLinks.push({
          id: crypto.randomUUID(),
          title: pendingLink,
          url: pendingLink,
        });
      }

      const result = await onSave(trimmedTitle, finalTags, files, finalLinks);
      if (!isOpenRef.current) return;

      if (!result.success) {
        setSubmitError(
          result.error ?? "Failed to update resource. Please try again.",
        );
      }
    } finally {
      saveInFlightRef.current = false;
      if (isOpenRef.current) {
        setIsSaving(false);
      }
    }
  }

  return (
    <div
      aria-labelledby="edit-resource-title"
      aria-modal="true"
      className={styles.overlay}
      role="dialog"
    >
      <button
        aria-label="Close edit dialog backdrop"
        className={styles.backdrop}
        disabled={isBusy}
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />
      <div className={styles.modal}>
        <header className={styles.header}>
          <h2 className={styles.title} id="edit-resource-title">
            <span aria-hidden="true" className={styles.titleIcon}>
              <Edit3 aria-hidden="true" size={18} strokeWidth={1.8} />
            </span>
            Edit Resource
          </h2>
          <button
            aria-label="Close edit dialog"
            className={styles.closeButton}
            disabled={isBusy}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        </header>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          {/* Title Field */}
          <div className={styles.field}>
            <label className={styles.label} htmlFor={titleId}>
              <span>Title / Folder Name</span>
            </label>
            <input
              aria-describedby={titleError ? "title-error" : undefined}
              aria-invalid={Boolean(titleError)}
              className={styles.input}
              id={titleId}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError && e.target.value.trim()) setTitleError(null);
              }}
              ref={titleInputRef}
              required
              type="text"
              value={title}
            />
            {titleError && (
              <p className={styles.error} id="title-error">
                {titleError}
              </p>
            )}
          </div>

          {/* Tags Field */}
          <div className={styles.field}>
            <label className={styles.label} htmlFor={tagsId}>
              <span>Tags</span>
              <span className={styles.hint}>Press Enter or comma to add</span>
            </label>
            <div className={styles.tagRow}>
              {tags.map((tag) => (
                <span className={styles.tag} key={tag}>
                  {tag}
                  <button
                    aria-label={`Remove tag ${tag}`}
                    className={styles.tagRemove}
                    onClick={() => removeTag(tag)}
                    type="button"
                  >
                    <X aria-hidden="true" size={16} strokeWidth={1.8} />
                  </button>
                </span>
              ))}
              <input
                className={styles.tagInput}
                id={tagsId}
                maxLength={MAX_TAG_LENGTH}
                onChange={(e) => {
                  setTagDraft(e.target.value);
                  if (tagError) setTagError(null);
                }}
                onKeyDown={handleTagKeyDown}
                placeholder={tags.length === 0 ? "Add tag..." : "Add more..."}
                type="text"
                value={tagDraft}
              />
            </div>
            {tagError && <p className={styles.error}>{tagError}</p>}
          </div>

          {/* Consists Of - Files Field */}
          <div className={styles.field}>
            <span className={styles.label}>
              <span>Files</span>
              <span className={styles.hint}>
                {files.length} {files.length === 1 ? "file" : "files"}
              </span>
            </span>

            {files.length > 0 && (
              <div className={styles.fileList}>
                {files.map((file) => (
                  <div className={styles.fileItem} key={file.id}>
                    <span aria-hidden="true" className={styles.fileIcon}>
                      <FileTypeIcon size={18} type={file.type} />
                    </span>
                    <div className={styles.fileInfo}>
                      <span className={styles.fileName}>{file.name}</span>
                      <span className={styles.fileMeta}>
                        {file.size !== undefined
                          ? formatFileSize(file.size)
                          : file.type.toUpperCase()}
                      </span>
                    </div>
                    <button
                      aria-label={`Remove file ${file.name}`}
                      className={styles.removeButton}
                      onClick={() => removeFile(file.id)}
                      title="Remove file"
                      type="button"
                    >
                      <X aria-hidden="true" size={16} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              aria-label="Upload files to resource"
              className={`${styles.dropzone} ${isDraggingOver ? styles.dropzoneActive : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onDragLeave={() => setIsDraggingOver(false)}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDraggingOver(true);
              }}
              onDrop={handleDrop}
              type="button"
            >
              <span aria-hidden="true" className={styles.dropzoneIcon}>
                <Upload aria-hidden="true" size={24} strokeWidth={1.8} />
              </span>
              <span className={styles.dropzoneTitle}>
                Upload New File(s) / Drag and Drop
              </span>
              <span className={styles.dropzoneHint}>
                Documents, images, code, archives — up to {MAX_FILE_SIZE_MB}MB
                each ({MAX_TOTAL_UPLOAD_MB}MB total)
              </span>
            </button>
            <input
              accept={ALLOWED_UPLOAD_EXTENSIONS.join(",")}
              className={styles.hiddenInput}
              multiple
              onChange={handleFileInputChange}
              ref={fileInputRef}
              type="file"
            />
            {fileError && <p className={styles.error}>{fileError}</p>}
          </div>

          {/* External Links Field */}
          <div className={styles.field}>
            <span className={styles.label}>
              <span>External Links</span>
              <span className={styles.hint}>
                {links.length} {links.length === 1 ? "link" : "links"}
              </span>
            </span>

            {links.length > 0 && (
              <div className={styles.linkList}>
                {links.map((link) => (
                  <div className={styles.linkItem} key={link.id}>
                    <span aria-hidden="true" className={styles.linkIcon}>
                      <Link2 aria-hidden="true" size={18} strokeWidth={1.8} />
                    </span>
                    <span className={styles.linkUrl}>{link.url}</span>
                    <button
                      aria-label={`Remove link ${link.url}`}
                      className={styles.removeButton}
                      onClick={() => removeLink(link.id)}
                      title="Remove link"
                      type="button"
                    >
                      <X aria-hidden="true" size={16} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.linkRow}>
              <input
                aria-label="Resource external link URL"
                className={styles.input}
                id={linkId}
                onChange={(event) => {
                  setLinkDraft(event.target.value);
                  if (linkError) setLinkError(null);
                  if (linkNotice) setLinkNotice(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addLink();
                  }
                }}
                placeholder="https://example.com/notes"
                type="url"
                value={linkDraft}
              />
              <button
                className={styles.linkAddButton}
                disabled={!linkDraft.trim() || isVerifyingLink || isSaving}
                onClick={addLink}
                type="button"
              >
                {isVerifyingLink ? "Verifying..." : "Add Link"}
              </button>
            </div>
            {linkError && <p className={styles.error}>{linkError}</p>}
            {linkNotice && !linkError && (
              <output className={styles.notice}>{linkNotice}</output>
            )}
          </div>

          {submitError && (
            <p className={styles.error} role="alert">
              {submitError}
            </p>
          )}

          <div className={styles.actions}>
            <button
              className={styles.cancelButton}
              disabled={isBusy}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className={styles.applyButton}
              disabled={isBusy}
              type="submit"
            >
              {isSaving ? "Saving..." : "Apply Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

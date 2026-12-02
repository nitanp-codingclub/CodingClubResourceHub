"use client";

import { AlertCircle, CheckCircle2, Link2, Upload, X } from "lucide-react";
import {
  type ChangeEvent,
  type DragEvent,
  useId,
  useRef,
  useState,
} from "react";
import { Footer } from "@/components/layout/Footer";
import { Navbar } from "@/components/layout/Navbar";
import { FileTypeIcon } from "@/components/ui/Icons";
import { createResource } from "@/lib/api";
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
import { formatFileSize } from "@/lib/utils";
import styles from "./page.module.css";

const ALLOWED_EXTENSIONS = ALLOWED_EXTENSION_NAMES;

type LinkEntry = {
  id: string;
  url: string;
};

function getExtension(fileName: string) {
  const ext = getNormalizedFileExtension(fileName);
  return ext ? ext.slice(1) : "";
}

function fileTypeFor(fileName: string) {
  const ext = getExtension(fileName);
  if (ext === "pdf") return "pdf" as const;
  if (["doc", "docx"].includes(ext)) return "doc" as const;
  if (["ppt", "pptx"].includes(ext)) return "ppt" as const;
  if (["xls", "xlsx", "csv"].includes(ext)) return "xls" as const;
  return "txt" as const;
}

function isValidUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default function CreatePage() {
  const titleId = useId();
  const tagsId = useId();
  const linkId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submitInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);

  const [title, setTitle] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [links, setLinks] = useState<LinkEntry[]>([]);
  const [linkDraft, setLinkDraft] = useState("");
  const [isVerifyingLink, setIsVerifyingLink] = useState(false);
  const [verifiedUrl, setVerifiedUrl] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tagError, setTagError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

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

  function validateAndAddFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    const accepted: File[] = [];
    let rejectionReason: string | null = null;
    let totalBytes = files.reduce((sum, item) => sum + item.size, 0);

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
      if (totalBytes + file.size > MAX_TOTAL_UPLOAD_BYTES) {
        rejectionReason = `Total upload size cannot exceed ${MAX_TOTAL_UPLOAD_MB}MB.`;
        continue;
      }
      totalBytes += file.size;
      accepted.push(file);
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

  function removeFile(indexToRemove: number) {
    setFiles((current) =>
      current.filter((_, index) => index !== indexToRemove),
    );
  }

  const isCurrentUrlVerified = Boolean(
    verifiedUrl && linkDraft.trim() && verifiedUrl === linkDraft.trim(),
  );

  function handleLinkDraftChange(value: string) {
    setLinkDraft(value);
    if (verifiedUrl && value.trim() !== verifiedUrl) {
      setVerifiedUrl(null);
    }
    if (verifyMessage) {
      setVerifyMessage(null);
    }
    if (linkError) {
      setLinkError(null);
    }
  }

  async function handleVerifyLink() {
    const raw = linkDraft.trim();
    if (!raw || verifyInFlightRef.current || submitInFlightRef.current) return;

    setVerifyMessage(null);
    setLinkError(null);

    if (links.length >= MAX_LINKS_PER_RESOURCE) {
      setVerifyMessage({
        text: `You can add at most ${MAX_LINKS_PER_RESOURCE} links.`,
        isError: true,
      });
      return;
    }

    if (raw.length > MAX_URL_LENGTH) {
      setVerifyMessage({
        text: `URL must be at most ${MAX_URL_LENGTH} characters.`,
        isError: true,
      });
      return;
    }

    if (!isValidUrl(raw)) {
      setVerifyMessage({
        text: "Please enter a valid HTTP or HTTPS URL to verify.",
        isError: true,
      });
      return;
    }

    if (
      isDuplicateUrl(
        links.map((link) => link.url),
        raw,
      )
    ) {
      setVerifyMessage({
        text: "This link has already been added.",
        isError: true,
      });
      return;
    }

    verifyInFlightRef.current = true;
    setIsVerifyingLink(true);
    try {
      const result = await verifyLinkWithSafeBrowsing(raw);

      if (result.safe) {
        setVerifiedUrl(raw);
        setVerifyMessage({
          text:
            result.message || "URL verified as safe. Click Add to include it.",
          isError: false,
        });
      } else if (result.outage) {
        setVerifiedUrl(raw);
        setVerifyMessage({
          text:
            result.error ||
            "Safe Browsing is temporarily unavailable. You can click Add to include it as unverified.",
          isError: false,
        });
      } else {
        setVerifiedUrl(null);
        setVerifyMessage({
          text:
            result.error ||
            "URL could not be verified with Google Safe Browsing.",
          isError: true,
        });
      }
    } finally {
      verifyInFlightRef.current = false;
      setIsVerifyingLink(false);
    }
  }

  function addLink() {
    const value = linkDraft.trim();
    if (!value) return;

    if (links.length >= MAX_LINKS_PER_RESOURCE) {
      setVerifyMessage({
        text: `You can add at most ${MAX_LINKS_PER_RESOURCE} links.`,
        isError: true,
      });
      return;
    }

    if (value.length > MAX_URL_LENGTH) {
      setVerifyMessage({
        text: `URL must be at most ${MAX_URL_LENGTH} characters.`,
        isError: true,
      });
      return;
    }

    if (!isCurrentUrlVerified) {
      setVerifyMessage({
        text: "Please verify the link before adding.",
        isError: true,
      });
      return;
    }

    if (
      isDuplicateUrl(
        links.map((link) => link.url),
        value,
      )
    ) {
      setVerifyMessage({
        text: "This link has already been added.",
        isError: true,
      });
      return;
    }

    setLinks((current) => [
      ...current,
      { id: crypto.randomUUID(), url: value },
    ]);
    setLinkDraft("");
    setVerifiedUrl(null);
    setVerifyMessage(null);
    setLinkError(null);
  }

  function removeLink(idToRemove: string) {
    setLinks((current) => current.filter((link) => link.id !== idToRemove));
  }

  function validateForm() {
    const nextErrors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextErrors.title = "Give the resource a title.";
    } else if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      nextErrors.title = `Title must be at most ${MAX_TITLE_LENGTH} characters.`;
    }
    if (linkDraft.trim()) {
      nextErrors.attachments =
        "Please verify and add your link before publishing.";
    } else if (files.length === 0 && links.length === 0) {
      nextErrors.attachments = "Attach at least one file or link.";
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitInFlightRef.current || isSubmitting || verifyInFlightRef.current)
      return;

    setSubmitError(null);
    setIsSuccess(false);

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

    if (!validateForm()) return;

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await createResource({
        title: title.trim(),
        tags: finalTags,
        files,
        links: links.map((link) => link.url),
      });

      if (result.success) {
        setIsSuccess(true);
        setTitle("");
        setTags([]);
        setTagDraft("");
        setTagError(null);
        setFiles([]);
        setFileError(null);
        setLinks([]);
        setLinkDraft("");
        setVerifiedUrl(null);
        setVerifyMessage(null);
        setLinkError(null);
        setErrors({});
      } else {
        setSubmitError(
          result.error ?? "Something went wrong. Please try again.",
        );
      }
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <Navbar />

      <main className={styles.main}>
        <div className={styles.hero}>
          <span className={styles.eyebrow}>CREATE RESOURCE</span>
          <h1 className={styles.heading}>Create Resource</h1>
          <p className={styles.subheading}>
            Share notes, sheets, or links with the Coding Club.
          </p>
        </div>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          {isSuccess && (
            <output className={styles.successBanner}>
              <CheckCircle2 aria-hidden="true" size={18} strokeWidth={1.8} />
              <span>Resource published successfully.</span>
            </output>
          )}

          {submitError && (
            <div
              className={styles.successBanner}
              style={{
                color: "var(--error-text)",
                borderColor: "rgba(248, 113, 113, 0.35)",
                background: "rgba(248, 113, 113, 0.1)",
              }}
              role="alert"
            >
              <AlertCircle aria-hidden="true" size={18} strokeWidth={1.8} />
              <span>{submitError}</span>
            </div>
          )}

          <div className={styles.field}>
            <label className={styles.label} htmlFor={titleId}>
              Title
            </label>
            <input
              className={styles.input}
              id={titleId}
              maxLength={MAX_TITLE_LENGTH}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Graph Algorithms - Shortest Path"
              type="text"
              value={title}
            />
            {errors.title && (
              <span className={styles.errorText}>{errors.title}</span>
            )}
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor={tagsId}>
              Tags
              <span className={styles.labelHint}>Press Enter to add</span>
            </label>
            <div className={styles.tagRow}>
              {tags.map((tag) => (
                <span className={styles.tag} key={tag}>
                  {tag}
                  <button
                    aria-label={`Remove ${tag} tag`}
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
                onChange={(event) => {
                  setTagDraft(event.target.value);
                  if (tagError) setTagError(null);
                }}
                onKeyDown={handleTagKeyDown}
                placeholder="Add tag..."
                type="text"
                value={tagDraft}
              />
            </div>
            {tagError && <span className={styles.errorText}>{tagError}</span>}
          </div>

          <div className={styles.field}>
            <span className={styles.label}>Consists Of</span>

            {files.length > 0 && (
              <div className={styles.fileList}>
                {files.map((file, index) => (
                  <div
                    className={styles.fileItem}
                    key={`${file.name}-${file.lastModified}-${index}`}
                  >
                    <span className={styles.fileIcon}>
                      <FileTypeIcon size={18} type={fileTypeFor(file.name)} />
                    </span>
                    <div className={styles.fileInfo}>
                      <span className={styles.fileName}>{file.name}</span>
                      <span className={styles.fileMeta}>
                        {formatFileSize(file.size)}
                      </span>
                    </div>
                    <button
                      aria-label={`Remove ${file.name}`}
                      className={styles.removeButton}
                      onClick={() => removeFile(index)}
                      type="button"
                    >
                      <X aria-hidden="true" size={16} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              aria-label="Upload files"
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
              <Upload
                aria-hidden="true"
                className={styles.dropzoneIcon}
                size={24}
                strokeWidth={1.8}
              />
              <span className={styles.dropzoneTitle}>
                Upload File / Drag and Drop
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
            {fileError && <span className={styles.errorText}>{fileError}</span>}

            <div className={styles.linkRow}>
              <input
                aria-label="Resource link URL"
                className={styles.input}
                id={linkId}
                onChange={(event) => handleLinkDraftChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (isCurrentUrlVerified) {
                      addLink();
                    } else {
                      handleVerifyLink();
                    }
                  }
                }}
                placeholder="Add link (URL)"
                type="url"
                value={linkDraft}
              />
              {isCurrentUrlVerified ? (
                <button
                  className={styles.linkAddButton}
                  onClick={addLink}
                  type="button"
                >
                  Add
                </button>
              ) : (
                <button
                  className={styles.linkVerifyButton}
                  disabled={!linkDraft.trim() || isVerifyingLink}
                  onClick={handleVerifyLink}
                  type="button"
                >
                  {isVerifyingLink && <span className={styles.buttonSpinner} />}
                  {isVerifyingLink ? "Verifying..." : "Verify"}
                </button>
              )}
            </div>
            {verifyMessage && (
              <span
                className={
                  verifyMessage.isError
                    ? styles.verifyError
                    : styles.verifySuccess
                }
                role={verifyMessage.isError ? "alert" : "status"}
              >
                {verifyMessage.text}
              </span>
            )}
            {linkError && !verifyMessage && (
              <span className={styles.errorText}>{linkError}</span>
            )}

            {links.length > 0 && (
              <div className={styles.linkList}>
                {links.map((link) => (
                  <div className={styles.linkItem} key={link.id}>
                    <Link2
                      aria-hidden="true"
                      className={styles.linkIcon}
                      size={18}
                      strokeWidth={1.8}
                    />
                    <span className={styles.linkUrl}>{link.url}</span>
                    <button
                      aria-label={`Remove link ${link.url}`}
                      className={styles.removeButton}
                      onClick={() => removeLink(link.id)}
                      type="button"
                    >
                      <X aria-hidden="true" size={16} strokeWidth={1.8} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {errors.attachments && (
              <span className={styles.errorText}>{errors.attachments}</span>
            )}

            <ul className={styles.helperList}>
              <li className={styles.helperItem}>
                Allowed types: Documents, Markdown, Images, Code, and Archives
                (up to {MAX_FILE_SIZE_MB}MB each, {MAX_TOTAL_UPLOAD_MB}MB total)
              </li>
              <li className={styles.helperItem}>
                Links are checked for safety before publishing
              </li>
            </ul>
          </div>

          <button
            className={styles.submitButton}
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting && <span className={styles.spinner} />}
            {isSubmitting ? "Publishing..." : "Add new resource"}
          </button>
        </form>
      </main>
      <Footer />
    </div>
  );
}

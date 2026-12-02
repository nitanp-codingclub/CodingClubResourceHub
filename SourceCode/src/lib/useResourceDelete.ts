"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import type { StatusBannerMessage } from "@/components/resources/ResourceStatusBanner";
import { deleteResource } from "@/lib/api";
import { useSavedResources } from "@/lib/saved-resources";

type DeleteTarget = {
  id: string;
  title?: string;
};

type UseResourceDeleteOptions = {
  /** Optional hook called right after deletion succeeds (e.g. redirect from detail view). */
  onDeleted?: (id: string) => void;
};

export function useResourceDelete(options?: UseResourceDeleteOptions) {
  const router = useRouter();
  const { flashNotice, markDeleted, setFlashNotice } = useSavedResources();
  const [pendingTarget, setPendingTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] =
    useState<StatusBannerMessage | null>(null);
  const inFlightRef = useRef(false);
  const pendingRedirectRef = useRef(false);

  // Consume cross-page flash notices (e.g. after deleting from /resource/[id]).
  // Skip when this hook instance just triggered a redirect so it doesn't swallow
  // its own flash message before the destination page mounts.
  useEffect(() => {
    if (flashNotice && !pendingRedirectRef.current) {
      setStatusMessage(flashNotice);
      setFlashNotice(null);
    }
  }, [flashNotice, setFlashNotice]);

  const requestDelete = useCallback((id: string, title?: string) => {
    if (inFlightRef.current) return;
    setDeleteError(null);
    setPendingTarget({ id, title });
  }, []);

  const cancelDelete = useCallback(() => {
    if (inFlightRef.current) return;
    setPendingTarget(null);
    setDeleteError(null);
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!pendingTarget || inFlightRef.current) return;

    const targetId = pendingTarget.id;
    inFlightRef.current = true;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const result = await deleteResource(targetId);

      if (!result.success) {
        const message =
          result.error ?? "Failed to delete resource. Please try again.";
        setDeleteError(message);
        setStatusMessage({ type: "error", text: message });
        return;
      }

      markDeleted(targetId);
      setPendingTarget(null);

      if (options?.onDeleted) {
        pendingRedirectRef.current = true;
        setFlashNotice({
          type: "success",
          text: "Resource deleted successfully!",
        });
        options.onDeleted(targetId);
      } else {
        setStatusMessage({
          type: "success",
          text: "Resource deleted successfully!",
        });
        router.refresh();
      }
    } finally {
      inFlightRef.current = false;
      setIsDeleting(false);
    }
  }, [markDeleted, options, pendingTarget, router, setFlashNotice]);

  const dismissStatus = useCallback(() => {
    setStatusMessage(null);
  }, []);

  return {
    deletingId: isDeleting ? (pendingTarget?.id ?? null) : null,
    isDeleting,
    statusMessage,
    dismissStatus,
    requestDelete,
    dialogProps: {
      isOpen: Boolean(pendingTarget),
      resourceTitle: pendingTarget?.title,
      isDeleting,
      error: deleteError,
      onCancel: cancelDelete,
      onConfirm: confirmDelete,
    },
  };
}

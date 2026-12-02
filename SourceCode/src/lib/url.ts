import { MAX_URL_LENGTH } from "./uploadRules";

export function normalizeSafeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (parsed.href.length > MAX_URL_LENGTH) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function isDuplicateUrl(
  existingUrls: string[],
  candidateUrl: string,
): boolean {
  const normalizedCandidate =
    normalizeSafeExternalUrl(candidateUrl) ?? candidateUrl.trim();
  if (!normalizedCandidate) return false;

  return existingUrls.some((existing) => {
    const normalizedExisting =
      normalizeSafeExternalUrl(existing) ?? existing.trim();
    return normalizedExisting === normalizedCandidate;
  });
}

type SafeBrowsingStubConfig = {
  status: number;
  matches: Array<{ threatType: string; threat: { url: string } }>;
};

const DEFAULT_CONFIG: SafeBrowsingStubConfig = {
  status: 200,
  matches: [],
};

let currentConfig: SafeBrowsingStubConfig = { ...DEFAULT_CONFIG };
let originalFetch: typeof globalThis.fetch | null = null;

function getRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

export function setSafeBrowsingStub(
  config: Partial<SafeBrowsingStubConfig>,
): void {
  currentConfig = {
    status: config.status ?? DEFAULT_CONFIG.status,
    matches: config.matches ?? DEFAULT_CONFIG.matches,
  };
}

export function resetSafeBrowsingStub(): void {
  currentConfig = { ...DEFAULT_CONFIG };
}

export function installSafeBrowsingStub(): void {
  if (originalFetch === null) {
    originalFetch = globalThis.fetch;
  }

  globalThis.fetch = async (
    input: RequestInfo | URL,
    _init?: RequestInit,
  ): Promise<Response> => {
    const url = getRequestUrl(input);

    if (url.startsWith("https://safebrowsing.googleapis.com/")) {
      return new Response(JSON.stringify({ matches: currentConfig.matches }), {
        status: currentConfig.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    throw new Error(`Unexpected external fetch in offline test: ${url}`);
  };
}

export function restoreFetch(): void {
  if (originalFetch !== null) {
    globalThis.fetch = originalFetch;
    originalFetch = null;
  }
}

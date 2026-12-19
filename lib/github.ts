// GitHub Releases watcher and asset downloader (docs/design/publisher.md, "GitHub read access").
// Pure fetch-injected module: no browser storage or global state dependencies.

export const DEFAULT_GITHUB_API_BASE_URL = "https://api.github.com";
const GITHUB_API_VERSION = "2022-11-28";

export type FetchFn = typeof fetch;

export interface ReleaseAsset {
  id: number;
  name: string;
  url: string;
  size: number;
  browserDownloadUrl: string;
}

export interface GitHubRelease {
  tagName: string;
  name: string;
  htmlUrl: string;
  assets: ReleaseAsset[];
}

export interface FetchLatestReleaseOptions {
  owner: string;
  repo: string;
  token?: string | undefined;
  fetchFn?: FetchFn | undefined;
  apiBaseUrl?: string | undefined;
}

export interface DownloadReleaseAssetOptions {
  assetApiUrl: string;
  token?: string | undefined;
  fetchFn?: FetchFn | undefined;
  apiBaseUrl?: string | undefined;
}

export interface PackageReleasePair {
  version: string;
  zip: ReleaseAsset;
  sig: ReleaseAsset;
}

export interface PackageReleasePairError {
  code: "INVALID_PACKAGE_NAME" | "NO_MATCHING_ASSETS" | "MISSING_ZIP" | "MISSING_SIG";
  message: string;
  missingFile?: string | undefined;
  version?: string | undefined;
}

export type PackageReleasePairResult =
  | { ok: true; pair: PackageReleasePair }
  | { ok: false; error: PackageReleasePairError };

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function validateRepoSegment(label: "owner" | "repo", value: string): string {
  if (value.length === 0) {
    throw new Error(`Invalid GitHub ${label}: must not be empty.`);
  }
  if (hasControlChar(value) || /\s/.test(value)) {
    throw new Error(`Invalid GitHub ${label}: must not contain whitespace or control characters.`);
  }
  if (value.includes("/") || value.includes("\\")) {
    throw new Error(`Invalid GitHub ${label}: must not contain slashes.`);
  }
  if (value === "." || value.includes("..")) {
    throw new Error(`Invalid GitHub ${label}: must not contain '..' or be '.'.`);
  }
  if (!/^[A-Za-z0-9_.-]+$/.test(value)) {
    throw new Error(`Invalid GitHub ${label}: contains unsupported characters.`);
  }
  return value;
}

function parseHttpsBaseUrl(apiBaseUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(apiBaseUrl);
  } catch {
    throw new Error(`Invalid GitHub API base URL: ${apiBaseUrl}`);
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`GitHub API base URL must use HTTPS: ${apiBaseUrl}`);
  }
  return parsed;
}

function buildApiHeaders(accept: string, token: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
  };
  const trimmedToken = token?.trim() ?? "";
  if (trimmedToken.length > 0) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }
  return headers;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(obj: Record<string, unknown>, key: string, context: string): string {
  const value = obj[key];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Invalid GitHub release payload: ${context}.${key} must be a non-empty string.`);
  }
  return value;
}

function requireNumber(obj: Record<string, unknown>, key: string, context: string): number {
  const value = obj[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Invalid GitHub release payload: ${context}.${key} must be a finite number.`);
  }
  return value;
}

function parseAsset(raw: unknown, index: number): ReleaseAsset {
  const context = `assets[${String(index)}]`;
  if (!isRecord(raw)) {
    throw new Error(`Invalid GitHub release payload: ${context} must be an object.`);
  }
  return {
    id: requireNumber(raw, "id", context),
    name: requireString(raw, "name", context),
    url: requireString(raw, "url", context),
    size: requireNumber(raw, "size", context),
    browserDownloadUrl: requireString(raw, "browser_download_url", context),
  };
}

function parseRelease(raw: unknown): GitHubRelease {
  if (!isRecord(raw)) {
    throw new Error("Invalid GitHub release payload: expected an object.");
  }
  const tagName = requireString(raw, "tag_name", "release");
  const htmlUrl = requireString(raw, "html_url", "release");
  const rawName = raw.name;
  const name = typeof rawName === "string" ? rawName : "";

  const rawAssets = raw.assets;
  if (!Array.isArray(rawAssets)) {
    throw new Error("Invalid GitHub release payload: release.assets must be an array.");
  }
  const assets = rawAssets.map((item, index) => parseAsset(item, index));

  return { tagName, name, htmlUrl, assets };
}

/**
 * Fetches and parses the latest release metadata for a GitHub repository.
 */
export async function fetchLatestRelease(options: FetchLatestReleaseOptions): Promise<GitHubRelease> {
  const owner = validateRepoSegment("owner", options.owner);
  const repo = validateRepoSegment("repo", options.repo);
  const baseUrl = parseHttpsBaseUrl(options.apiBaseUrl ?? DEFAULT_GITHUB_API_BASE_URL);
  const basePath = baseUrl.pathname.replace(/\/+$/, "");
  const endpoint = `${baseUrl.origin}${basePath}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`;

  const fetchImpl = options.fetchFn ?? globalThis.fetch;
  const response = await fetchImpl(endpoint, {
    method: "GET",
    headers: buildApiHeaders("application/vnd.github+json", options.token),
  });

  if (!response.ok) {
    throw new Error(`GitHub API request failed with HTTP ${String(response.status)} ${response.statusText}`.trim());
  }

  const raw: unknown = await response.json();
  return parseRelease(raw);
}

function compareSemverDesc(a: string, b: string): number {
  const partsA = a.split(".").map(Number);
  const partsB = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (partsB[i] ?? 0) - (partsA[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Finds the exact `<packageName>-<semver>.zip` and `<packageName>-<semver>.zip.sig` pair
 * in a release's asset list, returning a structured error naming the missing file if incomplete.
 */
export function findPackageReleasePair(assets: ReleaseAsset[], packageName: string): PackageReleasePairResult {
  if (packageName.length === 0 || hasControlChar(packageName) || /\s/.test(packageName) || packageName.includes("/")) {
    return {
      ok: false,
      error: {
        code: "INVALID_PACKAGE_NAME",
        message: "Package name must be a non-empty name without whitespace, slashes, or control characters.",
      },
    };
  }

  const pattern = new RegExp(`^${escapeRegExp(packageName)}-(\\d+\\.\\d+\\.\\d+)\\.zip(\\.sig)?$`);
  const byVersion = new Map<string, { zip?: ReleaseAsset; sig?: ReleaseAsset }>();

  for (const asset of assets) {
    const match = pattern.exec(asset.name);
    if (match === null) {
      continue;
    }
    const version = match[1];
    if (version === undefined) {
      continue;
    }
    const entry = byVersion.get(version) ?? {};
    if (match[2] === ".sig") {
      entry.sig = asset;
    } else {
      entry.zip = asset;
    }
    byVersion.set(version, entry);
  }

  const versions = Array.from(byVersion.keys()).sort(compareSemverDesc);
  const latestVersion = versions[0];
  if (latestVersion === undefined) {
    return {
      ok: false,
      error: {
        code: "NO_MATCHING_ASSETS",
        message: `No release assets matching ${packageName}-<semver>.zip or ${packageName}-<semver>.zip.sig were found.`,
        missingFile: `${packageName}-<semver>.zip`,
      },
    };
  }

  const pair = byVersion.get(latestVersion);
  if (pair?.zip === undefined) {
    const missingFile = `${packageName}-${latestVersion}.zip`;
    return {
      ok: false,
      error: {
        code: "MISSING_ZIP",
        message: `Missing release asset: ${missingFile}`,
        missingFile,
        version: latestVersion,
      },
    };
  }
  if (pair.sig === undefined) {
    const missingFile = `${packageName}-${latestVersion}.zip.sig`;
    return {
      ok: false,
      error: {
        code: "MISSING_SIG",
        message: `Missing signature file: ${missingFile}`,
        missingFile,
        version: latestVersion,
      },
    };
  }

  return {
    ok: true,
    pair: {
      version: latestVersion,
      zip: pair.zip,
      sig: pair.sig,
    },
  };
}

function validateAssetUrl(assetApiUrl: string, apiBaseUrl: string): string {
  const baseUrl = parseHttpsBaseUrl(apiBaseUrl);
  let assetUrl: URL;
  try {
    assetUrl = new URL(assetApiUrl);
  } catch {
    throw new Error(`Invalid GitHub asset URL: ${assetApiUrl}`);
  }
  if (assetUrl.protocol !== "https:") {
    throw new Error(`GitHub asset URL must use HTTPS: ${assetApiUrl}`);
  }
  if (assetUrl.origin !== baseUrl.origin) {
    throw new Error(`GitHub asset URL host must match ${baseUrl.origin}: ${assetApiUrl}`);
  }
  const basePrefix = baseUrl.pathname.replace(/\/+$/, "");
  if (basePrefix.length > 0 && !assetUrl.pathname.startsWith(`${basePrefix}/`)) {
    throw new Error(`GitHub asset URL path must be under ${basePrefix}: ${assetApiUrl}`);
  }
  return assetUrl.toString();
}

/**
 * Downloads a GitHub release asset binary using its API URL and returns its bytes.
 */
export async function downloadReleaseAsset(options: DownloadReleaseAssetOptions): Promise<Uint8Array> {
  const validatedUrl = validateAssetUrl(options.assetApiUrl, options.apiBaseUrl ?? DEFAULT_GITHUB_API_BASE_URL);
  const fetchImpl = options.fetchFn ?? globalThis.fetch;
  const response = await fetchImpl(validatedUrl, {
    method: "GET",
    headers: buildApiHeaders("application/octet-stream", options.token),
  });

  if (!response.ok) {
    throw new Error(`GitHub asset download failed with HTTP ${String(response.status)} ${response.statusText}`.trim());
  }

  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

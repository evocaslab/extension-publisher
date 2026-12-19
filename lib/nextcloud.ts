// Pure Nextcloud WebDAV + OCS share permission helpers (docs/design/publisher.md).
// Runs in the browser extension background worker with the signed-in Nextcloud session; holds no secrets.

/** Minimal `fetch` signature so unit tests can inject deterministic offline mocks. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Parsed parts of a Nextcloud WebDAV folder URL. */
export interface ParsedFolderUrl {
  origin: string;
  basePath: string;
  davBaseUrl: string;
  user: string;
  folderPath: string;
}

/** Context required for every Nextcloud WebDAV request. */
export interface NextcloudContext {
  davBaseUrl: string;
  requestToken: string;
  fetch?: FetchLike | undefined;
}

/** Direct child entry returned by `listFolder`. */
export interface DavEntry {
  name: string;
  size: number;
  etag?: string | undefined;
}

/** Result of `putFileIfAbsent`. */
export interface PutIfAbsentResult {
  status: "created" | "exists";
}

const DAV_FILES_RE = /^(.*)\/remote\.php\/dav\/files\/([^/]+)(?:\/(.*))?$/;

const PROPFIND_BODY = [
  '<?xml version="1.0" encoding="utf-8"?>',
  '<d:propfind xmlns:d="DAV:">',
  "  <d:prop>",
  "    <d:getcontentlength/>",
  "    <d:getetag/>",
  "    <d:resourcetype/>",
  "  </d:prop>",
  "</d:propfind>",
].join("\n");

/**
 * Validates an HTTPS Nextcloud WebDAV folder URL and extracts `{ origin, basePath, davBaseUrl, user, folderPath }`.
 * Throws a clear error if the URL is invalid, not HTTPS, or not a `/remote.php/dav/files/<user>/...` URL.
 */
export function parseFolderUrl(folderUrl: string): ParsedFolderUrl {
  let parsed: URL;
  try {
    parsed = new URL(folderUrl);
  } catch {
    throw new Error("Invalid folder URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Folder URL must use HTTPS.");
  }

  const match = DAV_FILES_RE.exec(parsed.pathname);
  if (!match) {
    throw new Error("Folder URL must point to /remote.php/dav/files/<user>/...");
  }

  const basePath = (match[1] ?? "").replace(/\/+$/, "");
  const rawUser = match[2] ?? "";
  if (rawUser.length === 0) {
    throw new Error("Folder URL is missing the Nextcloud user segment.");
  }

  const user = decodeURIComponent(rawUser);
  const davBaseUrl = `${parsed.origin}${basePath}/remote.php/dav/files/${rawUser}`;
  const folderPath = (match[3] ?? "")
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => decodeURIComponent(segment))
    .join("/");

  return {
    origin: parsed.origin,
    basePath,
    davBaseUrl,
    user,
    folderPath,
  };
}

function buildDavUrl(davBaseUrl: string, relativePath: string): string {
  const base = davBaseUrl.replace(/\/+$/, "");
  const segments = relativePath.split("/").filter((segment) => segment.length > 0);
  for (const segment of segments) {
    if (segment === "." || segment === "..") {
      throw new Error(`Invalid WebDAV path segment: "${segment}"`);
    }
  }
  if (segments.length === 0) {
    return base;
  }
  return `${base}/${segments.map((segment) => encodeURIComponent(segment)).join("/")}`;
}

function sendDavRequest(
  ctx: NextcloudContext,
  method: string,
  relativePath: string,
  options?: {
    headers?: Record<string, string>;
    body?: BodyInit;
  },
): Promise<Response> {
  const fetchFn = ctx.fetch ?? globalThis.fetch;
  const url = buildDavUrl(ctx.davBaseUrl, relativePath);
  const headers: Record<string, string> = {
    ...options?.headers,
    requesttoken: ctx.requestToken,
    "X-Requested-With": "XMLHttpRequest",
    "OCS-APIRequest": "true",
  };
  const init: RequestInit = {
    method,
    headers,
    credentials: "same-origin",
  };
  if (options?.body !== undefined) {
    init.body = options.body;
  }
  return fetchFn(url, init);
}

/** Ensures a folder exists via WebDAV `MKCOL` (accepts `201` created or `405` already exists). */
export async function ensureFolder(ctx: NextcloudContext, folderPath: string): Promise<void> {
  const response = await sendDavRequest(ctx, "MKCOL", folderPath);
  if (response.status === 201 || response.status === 405) {
    return;
  }
  throw new Error(`MKCOL "${folderPath}" failed with status ${String(response.status)}.`);
}

function unescapeXml(text: string): string {
  return text
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function extractTagText(xml: string, localName: string): string | undefined {
  const pattern = new RegExp(`<(?:[a-zA-Z_][\\w.-]*:)?${localName}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[a-zA-Z_][\\w.-]*:)?${localName}>`, "i");
  const match = pattern.exec(xml);
  if (!match) {
    return undefined;
  }
  return unescapeXml((match[1] ?? "").trim());
}

/**
 * Lists direct children of a folder via WebDAV `PROPFIND` (`Depth: 1`).
 * Never includes the folder itself.
 */
export async function listFolder(ctx: NextcloudContext, folderPath: string): Promise<DavEntry[]> {
  const response = await sendDavRequest(ctx, "PROPFIND", folderPath, {
    headers: {
      Depth: "1",
      "Content-Type": "application/xml; charset=utf-8",
    },
    body: PROPFIND_BODY,
  });

  if (response.status !== 207 && !response.ok) {
    throw new Error(`PROPFIND "${folderPath}" failed with status ${String(response.status)}.`);
  }

  const xml = await response.text();
  const targetUrl = buildDavUrl(ctx.davBaseUrl, folderPath);
  const targetPathname = new URL(targetUrl).pathname.replace(/\/+$/, "");

  const responsePattern = /<(?:[a-zA-Z_][\w.-]*:)?response(?:\s[^>]*)?>([\s\S]*?)<\/(?:[a-zA-Z_][\w.-]*:)?response>/gi;
  const entries: DavEntry[] = [];

  for (const match of xml.matchAll(responsePattern)) {
    const block = match[1] ?? "";
    const rawHref = extractTagText(block, "href");
    if (rawHref === undefined || rawHref.length === 0) {
      continue;
    }

    const entryPathname = new URL(rawHref, targetUrl).pathname.replace(/\/+$/, "");
    if (entryPathname === targetPathname) {
      continue;
    }
    if (!entryPathname.startsWith(`${targetPathname}/`)) {
      continue;
    }

    const remainder = entryPathname.slice(targetPathname.length + 1);
    if (remainder.length === 0 || remainder.includes("/")) {
      continue;
    }

    const name = decodeURIComponent(remainder);
    const rawLength = extractTagText(block, "getcontentlength");
    const parsedLength = rawLength !== undefined && rawLength.length > 0 ? Number(rawLength) : 0;
    const size = Number.isFinite(parsedLength) && parsedLength >= 0 ? parsedLength : 0;
    const etag = extractTagText(block, "getetag");

    const entry: DavEntry = { name, size };
    if (etag !== undefined && etag.length > 0) {
      entry.etag = etag;
    }
    entries.push(entry);
  }

  return entries;
}

/**
 * Uploads immutable release bytes with `PUT` and `If-None-Match: *`.
 * Returns `{ status: "created" }` on `201`/`204` and `{ status: "exists" }` on `412`.
 */
export async function putFileIfAbsent(
  ctx: NextcloudContext,
  path: string,
  bytes: Uint8Array,
): Promise<PutIfAbsentResult> {
  const response = await sendDavRequest(ctx, "PUT", path, {
    headers: {
      "If-None-Match": "*",
      "Content-Type": "application/octet-stream",
    },
    body: new Uint8Array(bytes),
  });

  if (response.status === 201 || response.status === 204) {
    return { status: "created" };
  }
  if (response.status === 412) {
    return { status: "exists" };
  }
  throw new Error(`PUT "${path}" failed with status ${String(response.status)}.`);
}

/**
 * Uploads or overwrites a guide file (`Readme.md`, `INSTALL-*.md`) with `PUT` (no `If-None-Match`).
 */
export async function putFileOverwrite(
  ctx: NextcloudContext,
  path: string,
  textOrBytes: string | Uint8Array,
): Promise<void> {
  const isText = typeof textOrBytes === "string";
  const response = await sendDavRequest(ctx, "PUT", path, {
    headers: {
      "Content-Type": isText ? "text/plain; charset=utf-8" : "application/octet-stream",
    },
    body: isText ? textOrBytes : new Uint8Array(textOrBytes),
  });

  if (!response.ok) {
    throw new Error(`PUT "${path}" failed with status ${String(response.status)}.`);
  }
}

/**
 * Downloads file bytes via `GET` for post-upload read-back verification.
 */
export async function getFileBytes(ctx: NextcloudContext, path: string): Promise<Uint8Array> {
  const response = await sendDavRequest(ctx, "GET", path);
  if (!response.ok) {
    throw new Error(`GET "${path}" failed with status ${String(response.status)}.`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Deletes a file via `DELETE` (accepts `204` deleted or `404` already absent).
 */
export async function deleteFile(ctx: NextcloudContext, path: string): Promise<void> {
  const response = await sendDavRequest(ctx, "DELETE", path);
  if (response.status === 204 || response.status === 404) {
    return;
  }
  throw new Error(`DELETE "${path}" failed with status ${String(response.status)}.`);
}

const READ_BIT = 1;
const WRITE_BITS = 2 | 4 | 8; // update (2), create (4), delete (8)

/**
 * Checks that an OCS share permission bitmask grants read (`1`) while update (`2`), create (`4`),
 * and delete (`8`) are ALL absent (so Nextcloud 35's `permissions=17` read+share passes).
 */
export function isReadOnlySharePermissions(permissions: number): boolean {
  if (!Number.isInteger(permissions) || permissions < 0) {
    return false;
  }
  return (permissions & READ_BIT) === READ_BIT && (permissions & WRITE_BITS) === 0;
}

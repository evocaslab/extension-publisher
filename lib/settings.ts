// Settings entries (docs/design/publisher.md, "How C works"): one entry per tool, each with its own folder. Entries are
// kept without their token; tokens live in their own record, in `storage.local`, or in `storage.session` (memory only)
// when the "this browser session only" switch is on.

export const MAX_KEEP = 3;

export interface Entry {
  /** GitHub repository, `owner/name`. */
  repository: string;
  /** Package name in `<package>-<semver>.zip`. */
  packageName: string;
  /** Raw Ed25519 public key (base64) the signature is checked with. */
  publicKey: string;
  /** Address of the Nextcloud folder the packages go into. */
  folder: string;
  /** How many versions stay in the folder: 1 to MAX_KEEP. */
  keep: number;
  /** Languages of the install guides, for example `en`, `uk`. */
  languages: string[];
  /** Read-only GitHub token for the repository. */
  token: string;
}

export interface Settings {
  entries: Entry[];
  /** Keep tokens only for this browser session (`storage.session`) instead of on disk (`storage.local`). */
  sessionTokensOnly: boolean;
}

/** The part of a `browser.storage` area that the settings use. */
export interface Area {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (key: string) => Promise<void>;
}

export interface Areas {
  local: Area;
  session: Area;
}

export const DEFAULT_SETTINGS: Settings = { entries: [], sessionTokensOnly: false };

export function newEntry(): Entry {
  return { repository: "", packageName: "", publicKey: "", folder: "", keep: MAX_KEEP, languages: ["en", "uk"], token: "" };
}

/** What is wrong with an entry, one sentence each; empty when it can be saved. */
export function validateEntry(entry: Entry): string[] {
  const errors: string[] = [];
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(entry.repository)) {
    errors.push("Repository must look like owner/name.");
  }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(entry.packageName)) {
    errors.push("Package name may hold only lower-case letters, digits and hyphens.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(entry.publicKey)) {
    errors.push("Public key must be base64.");
  }
  if (!isHttpsAddress(entry.folder)) {
    errors.push("Folder must be an https address.");
  }
  if (!Number.isInteger(entry.keep) || entry.keep < 1 || entry.keep > MAX_KEEP) {
    errors.push(`Keep must be a whole number from 1 to ${String(MAX_KEEP)}.`);
  }
  if (entry.languages.length === 0 || !entry.languages.every((code) => /^[a-z]{2,3}$/.test(code))) {
    errors.push("Languages must be a non-empty list of codes such as en, uk.");
  }
  return errors;
}

function isHttpsAddress(text: string): boolean {
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
}

/** Every error of every entry, prefixed with the entry's place in the list; empty when all can be saved. */
export function validateSettings(settings: Settings): string[] {
  return settings.entries.flatMap((entry, index) =>
    validateEntry(entry).map((error) => `Entry ${String(index + 1)}: ${error}`),
  );
}

const ENTRIES = "entries";
const TOKENS = "tokens";
const SESSION_ONLY = "sessionTokensOnly";

/** Saves the settings. Throws, and writes nothing, when an entry is invalid. */
export async function saveSettings(areas: Areas, settings: Settings): Promise<void> {
  const errors = validateSettings(settings);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  const tokens = settings.entries.map((entry) => entry.token);
  const withoutTokens = settings.entries.map((entry) => ({ ...entry, token: "" }));
  const [target, other] = settings.sessionTokensOnly ? [areas.session, areas.local] : [areas.local, areas.session];
  await target.set({ [TOKENS]: tokens });
  await other.remove(TOKENS);
  await areas.local.set({ [ENTRIES]: withoutTokens, [SESSION_ONLY]: settings.sessionTokensOnly });
}

export async function loadSettings(areas: Areas): Promise<Settings> {
  const base = await areas.local.get(ENTRIES);
  const flag = await areas.local.get(SESSION_ONLY);
  const sessionTokensOnly = flag[SESSION_ONLY] === true;
  const stored = await (sessionTokensOnly ? areas.session : areas.local).get(TOKENS);
  const tokens = Array.isArray(stored[TOKENS]) ? (stored[TOKENS] as unknown[]) : [];
  const entries = Array.isArray(base[ENTRIES]) ? (base[ENTRIES] as Entry[]) : [];
  return {
    sessionTokensOnly,
    entries: entries.map((entry, index) => {
      const token = tokens[index];
      return { ...newEntry(), ...entry, token: typeof token === "string" ? token : "" };
    }),
  };
}

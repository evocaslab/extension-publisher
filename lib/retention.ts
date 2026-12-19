// Pure release-retention planner (docs/design/publisher.md, "Cleanup" and "What cleanup may delete").

export const MIN_KEEP = 1;
export const MAX_KEEP = 3;

export interface RetentionOptions {
  /** Package name in `<package>-<semver>.zip(.sig)`. */
  packageName: string;
  /** How many newest versions to keep, clamped to `[1, 3]` (default 3). */
  keep?: number | undefined;
  /** Version just published; never marked for deletion even if older than the newest `keep` versions. */
  justWrittenVersion?: string | undefined;
}

export interface RetentionPlan {
  /** Matched versions kept, sorted by SemVer descending. */
  keptVersions: string[];
  /** Exact filenames to delete (both `.zip` and `.zip.sig` for each pruned version). */
  deleteFiles: string[];
  /** Filenames in the input that did not match `<packageName>-<semver>.zip(.sig)`. */
  untouchedFiles: string[];
}

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

const PACKAGE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DIGITS_ONLY = /^\d+$/;

/** Validates `packageName` so matching can never cross paths or match wildcards. */
export function validatePackageName(packageName: string): void {
  if (
    packageName.length === 0 ||
    /\s/.test(packageName) ||
    packageName.includes("/") ||
    packageName.includes("\\") ||
    packageName.includes("..") ||
    !PACKAGE_NAME_PATTERN.test(packageName)
  ) {
    throw new Error(`Invalid packageName: ${JSON.stringify(packageName)}`);
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFilenamePattern(packageName: string): RegExp {
  const escaped = escapeRegExp(packageName);
  return new RegExp(
    `^${escaped}-((?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)\\.(?:0|[1-9]\\d*)(?:-[0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*)?)\\.zip(?:\\.sig)?$`,
  );
}

function parseSemver(version: string): ParsedSemver | undefined {
  const dashIndex = version.indexOf("-");
  const core = dashIndex === -1 ? version : version.slice(0, dashIndex);
  const prereleaseRaw = dashIndex === -1 ? undefined : version.slice(dashIndex + 1);

  const parts = core.split(".");
  if (parts.length !== 3) {
    return undefined;
  }
  const [majorStr, minorStr, patchStr] = parts;
  if (majorStr === undefined || minorStr === undefined || patchStr === undefined) {
    return undefined;
  }

  return {
    major: Number.parseInt(majorStr, 10),
    minor: Number.parseInt(minorStr, 10),
    patch: Number.parseInt(patchStr, 10),
    prerelease: prereleaseRaw === undefined ? [] : prereleaseRaw.split("."),
  };
}

function compareIdentifiers(a: string, b: string): number {
  const aNumeric = DIGITS_ONLY.test(a);
  const bNumeric = DIGITS_ONLY.test(b);

  if (aNumeric && bNumeric) {
    return Number.parseInt(a, 10) - Number.parseInt(b, 10);
  }
  if (aNumeric) {
    return -1;
  }
  if (bNumeric) {
    return 1;
  }
  if (a < b) {
    return -1;
  }
  if (a > b) {
    return 1;
  }
  return 0;
}

/** Compares two SemVer strings in descending order (newer version first). */
function compareSemverDesc(a: string, b: string): number {
  const parsedA = parseSemver(a);
  const parsedB = parseSemver(b);
  if (parsedA === undefined || parsedB === undefined) {
    return 0;
  }

  if (parsedA.major !== parsedB.major) {
    return parsedB.major - parsedA.major;
  }
  if (parsedA.minor !== parsedB.minor) {
    return parsedB.minor - parsedA.minor;
  }
  if (parsedA.patch !== parsedB.patch) {
    return parsedB.patch - parsedA.patch;
  }

  const preA = parsedA.prerelease;
  const preB = parsedB.prerelease;
  if (preA.length === 0 && preB.length === 0) {
    return 0;
  }
  if (preA.length === 0) {
    return -1;
  }
  if (preB.length === 0) {
    return 1;
  }

  const minLen = Math.min(preA.length, preB.length);
  for (let i = 0; i < minLen; i += 1) {
    const idA = preA[i];
    const idB = preB[i];
    if (idA === undefined || idB === undefined) {
      break;
    }
    const cmp = compareIdentifiers(idA, idB);
    if (cmp !== 0) {
      return -cmp;
    }
  }

  return preB.length - preA.length;
}

function clampKeep(keep: number | undefined): number {
  if (keep === undefined || Number.isNaN(keep)) {
    return MAX_KEEP;
  }
  return Math.min(MAX_KEEP, Math.max(MIN_KEEP, Math.trunc(keep)));
}

/**
 * Plans which release files to delete and which to keep in a Nextcloud folder.
 *
 * Only exact `<packageName>-<semver>.zip` and `<packageName>-<semver>.zip.sig` names are considered.
 * Keeps the newest `keep` versions (clamped to `[1, 3]`, default `3`) plus `justWrittenVersion`,
 * and deletes both `.zip` and `.zip.sig` (or any orphan of either) for pruned versions.
 */
export function planRetention(filenames: readonly string[], options: RetentionOptions): RetentionPlan {
  validatePackageName(options.packageName);

  const keepLimit = clampKeep(options.keep);
  const pattern = buildFilenamePattern(options.packageName);
  const filesByVersion = new Map<string, string[]>();
  const untouchedFiles: string[] = [];

  for (const filename of filenames) {
    const match = pattern.exec(filename);
    const version = match?.[1];
    if (version === undefined) {
      untouchedFiles.push(filename);
      continue;
    }
    const group = filesByVersion.get(version);
    if (group === undefined) {
      filesByVersion.set(version, [filename]);
    } else {
      group.push(filename);
    }
  }

  const sortedVersions = [...filesByVersion.keys()].sort(compareSemverDesc);
  const keptVersions: string[] = [];
  const deleteFiles: string[] = [];

  for (const [index, version] of sortedVersions.entries()) {
    const isKept = index < keepLimit || version === options.justWrittenVersion;
    if (isKept) {
      keptVersions.push(version);
    } else {
      const files = filesByVersion.get(version);
      if (files !== undefined) {
        deleteFiles.push(...files);
      }
    }
  }

  return { keptVersions, deleteFiles, untouchedFiles };
}

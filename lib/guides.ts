// Pure bilingual install-guide renderer (docs/design/publisher.md, "Folders, shares and guide files").
// Renders `Readme.md` (shown above Nextcloud's file list) and `INSTALL-<lang>.md` files for non-engineers,
// keeping every copyable value on its own fenced code line without trailing punctuation.

export type SupportedLanguage = "en" | "uk";

export interface GuideInput {
  /** Package name in `<package>-<semver>.zip`, e.g. `merge-reports`. */
  packageName: string;
  /** Current semantic version, e.g. `0.13.0`. */
  version: string;
  /** Zip filename in the folder; defaults to `<packageName>-<version>.zip`. */
  zipFilename?: string;
  /** Human-readable extension name; defaults to `packageName`. */
  displayName?: string;
  /** Short description of what the extension does. */
  description?: string;
  /** Folder name on disk / in Nextcloud. */
  folderName: string;
  /** Nextcloud folder address (URL) to paste into extension settings. */
  folderUrl: string;
  /** Browser extension ID. */
  extensionId: string;
  /** Configured language codes, e.g. `["en", "uk"]`. */
  languages: readonly string[];
}

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  uk: "Українська",
};

function resolveZipFilename(input: GuideInput): string {
  return input.zipFilename ?? `${input.packageName}-${input.version}.zip`;
}

function resolveDisplayName(input: GuideInput): string {
  return input.displayName ?? input.packageName;
}

function normalizeLanguages(languages: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of languages) {
    const code = raw.trim().toLowerCase();
    if (code.length > 0 && !seen.has(code)) {
      seen.add(code);
      result.push(code);
    }
  }
  return result;
}

function isSupportedLanguage(code: string): code is SupportedLanguage {
  return code === "en" || code === "uk";
}

function codeBlock(value: string): string {
  return `\`\`\`\n${value}\n\`\`\``;
}

/** Renders `Readme.md` shown above Nextcloud's file list. */
export function renderFolderReadme(input: GuideInput): string {
  const title = resolveDisplayName(input);
  const zipFilename = resolveZipFilename(input);
  const languages = normalizeLanguages(input.languages);

  const lines: string[] = [
    `# ${title}`,
    "",
    `Current version: **${input.version}**`,
    "",
    "Latest package:",
    "",
    codeBlock(zipFilename),
  ];

  if (input.description !== undefined && input.description.trim().length > 0) {
    lines.push("", input.description.trim());
  }

  lines.push("", "## Install guides", "");
  if (languages.length === 0) {
    lines.push("No install guide languages configured.");
  } else {
    for (const code of languages) {
      const label = isSupportedLanguage(code) ? LANGUAGE_LABELS[code] : code;
      lines.push(`- [${label}](INSTALL-${code}.md)`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function renderEnglishGuide(input: GuideInput, fallbackFrom?: string): string {
  const title = resolveDisplayName(input);
  const zipFilename = resolveZipFilename(input);
  const lines: string[] = [`# ${title} — Install Guide`, ""];

  if (fallbackFrom !== undefined) {
    lines.push(
      `> Note: No translation is available for "${fallbackFrom}". Showing the English guide instead.`,
      "",
    );
  }

  lines.push(`Version: **${input.version}**`);

  if (input.description !== undefined && input.description.trim().length > 0) {
    lines.push("", input.description.trim());
  }

  lines.push(
    "",
    "## Steps",
    "",
    "1. Download the package file from this folder and unpack (extract) it into a folder on your computer:",
    "",
    codeBlock(zipFilename),
    "",
    "2. Open your browser's extensions page (for example, `chrome://extensions` in Chrome, Edge, or Brave).",
    "",
    "3. Turn on **Developer mode** using the toggle in the top-right corner.",
    "",
    "4. Click **Load unpacked** and select the unpacked folder:",
    "",
    codeBlock(input.folderName),
    "",
    "5. Check the extension ID if needed:",
    "",
    codeBlock(input.extensionId),
    "",
    "6. Open the extension's settings and paste the update folder address:",
    "",
    codeBlock(input.folderUrl),
  );

  return `${lines.join("\n")}\n`;
}

function renderUkrainianGuide(input: GuideInput): string {
  const title = resolveDisplayName(input);
  const zipFilename = resolveZipFilename(input);
  const lines: string[] = [
    `# ${title} — Інструкція зі встановлення`,
    "",
    `Версія: **${input.version}**`,
  ];

  if (input.description !== undefined && input.description.trim().length > 0) {
    lines.push("", input.description.trim());
  }

  lines.push(
    "",
    "## Кроки встановлення",
    "",
    "1. Завантажте файл пакета з цієї папки та розпакуйте його в папку на вашому комп'ютері:",
    "",
    codeBlock(zipFilename),
    "",
    "2. Відкрийте сторінку розширень у браузері (наприклад, `chrome://extensions` у Chrome, Edge або Brave).",
    "",
    "3. Увімкніть **Режим розробника** перемикачем у правому верхньому куті.",
    "",
    "4. Натисніть **Завантажити розпаковане розширення** та виберіть розпаковану папку:",
    "",
    codeBlock(input.folderName),
    "",
    "5. За потреби перевірте ідентифікатор розширення:",
    "",
    codeBlock(input.extensionId),
    "",
    "6. Відкрийте налаштування розширення та вставте адресу папки оновлень:",
    "",
    codeBlock(input.folderUrl),
  );

  return `${lines.join("\n")}\n`;
}

/**
 * Renders `INSTALL-<lang>.md` for `en` and `uk`.
 * Unknown language codes fall back to `en` with a clear note.
 */
export function renderInstallGuide(lang: string, input: GuideInput): string {
  const normalized = lang.trim().toLowerCase();
  if (normalized === "uk") {
    return renderUkrainianGuide(input);
  }
  if (normalized === "en") {
    return renderEnglishGuide(input);
  }
  const fallbackLabel = normalized.length > 0 ? normalized : lang;
  return renderEnglishGuide(input, fallbackLabel);
}

/** Renders the full set of guide files (`Readme.md` + `INSTALL-<lang>.md` per configured language). */
export function renderGuideSet(input: GuideInput): Record<string, string> {
  const files: Record<string, string> = {
    "Readme.md": renderFolderReadme(input),
  };
  for (const code of normalizeLanguages(input.languages)) {
    files[`INSTALL-${code}.md`] = renderInstallGuide(code, input);
  }
  return files;
}

/**
 * Returns `true` when the existing guide files differ from `next` (by filename or content),
 * so guides are rewritten only when a value, language list, or version changes.
 */
export function needsGuideUpdate(
  existing: Readonly<Record<string, string>>,
  next: Readonly<Record<string, string>>,
): boolean {
  const existingKeys = Object.keys(existing);
  const nextKeys = Object.keys(next);
  if (existingKeys.length !== nextKeys.length) {
    return true;
  }
  for (const key of nextKeys) {
    if (existing[key] !== next[key]) {
      return true;
    }
  }
  return false;
}

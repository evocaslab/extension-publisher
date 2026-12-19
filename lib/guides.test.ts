import { describe, expect, it } from "vitest";

import {
  type GuideInput,
  needsGuideUpdate,
  renderFolderReadme,
  renderGuideSet,
  renderInstallGuide,
} from "./guides";

const baseInput: GuideInput = {
  packageName: "merge-reports",
  displayName: "Merge Reports",
  version: "0.13.0",
  description: "Collects and formats documentation snapshots in the browser.",
  folderName: "merge-reports-0.13.0",
  folderUrl: "https://cloud.example.com/remote.php/dav/files/pub/Extensions/merge-reports",
  extensionId: "abcdefghijklmnopabcdefghijklmnop",
  languages: ["en", "uk"],
};

function expectIsolatedCodeLine(markdown: string, value: string): void {
  const expectedBlock = `\`\`\`\n${value}\n\`\`\``;
  expect(markdown).toContain(expectedBlock);
  const lines = markdown.split("\n");
  expect(lines).toContain(value);
}

describe("guides", () => {
  describe("renderFolderReadme", () => {
    it("renders version, package filename, description, and links for each language", () => {
      const readme = renderFolderReadme(baseInput);

      expect(readme).toContain("# Merge Reports");
      expect(readme).toContain("0.13.0");
      expectIsolatedCodeLine(readme, "merge-reports-0.13.0.zip");
      expect(readme).toContain("Collects and formats documentation snapshots in the browser.");
      expect(readme).toContain("[English](INSTALL-en.md)");
      expect(readme).toContain("[Українська](INSTALL-uk.md)");
    });

    it("normalizes and deduplicates language codes", () => {
      const readme = renderFolderReadme({
        ...baseInput,
        languages: [" EN ", "uk", "en", "FR"],
      });

      expect(readme).toContain("[English](INSTALL-en.md)");
      expect(readme).toContain("[Українська](INSTALL-uk.md)");
      expect(readme).toContain("[fr](INSTALL-fr.md)");
      expect(readme.match(/INSTALL-en\.md/g)).toHaveLength(1);
    });

    it("handles an empty language list", () => {
      const readme = renderFolderReadme({ ...baseInput, languages: [] });

      expect(readme).toContain("No install guide languages configured.");
    });
  });

  describe("renderInstallGuide", () => {
    it("renders the English guide with every copyable value on its own code line", () => {
      const guide = renderInstallGuide("en", baseInput);

      expect(guide).toContain("# Merge Reports — Install Guide");
      expect(guide).toContain("0.13.0");
      expect(guide).toContain("chrome://extensions");
      expect(guide).toContain("Developer mode");
      expect(guide).toContain("Load unpacked");
      expectIsolatedCodeLine(guide, "merge-reports-0.13.0.zip");
      expectIsolatedCodeLine(guide, baseInput.folderName);
      expectIsolatedCodeLine(guide, baseInput.extensionId);
      expectIsolatedCodeLine(guide, baseInput.folderUrl);
    });

    it("renders the Ukrainian guide with every copyable value on its own code line", () => {
      const guide = renderInstallGuide("uk", baseInput);

      expect(guide).toContain("# Merge Reports — Інструкція зі встановлення");
      expect(guide).toContain("0.13.0");
      expect(guide).toContain("chrome://extensions");
      expect(guide).toContain("Режим розробника");
      expect(guide).toContain("Завантажити розпаковане розширення");
      expectIsolatedCodeLine(guide, "merge-reports-0.13.0.zip");
      expectIsolatedCodeLine(guide, baseInput.folderName);
      expectIsolatedCodeLine(guide, baseInput.extensionId);
      expectIsolatedCodeLine(guide, baseInput.folderUrl);
    });

    it("handles uppercase and whitespace-padded language codes", () => {
      const guide = renderInstallGuide(" UK ", baseInput);

      expect(guide).toContain("# Merge Reports — Інструкція зі встановлення");
    });

    it("falls back to English with a clear note for unknown language codes", () => {
      const guide = renderInstallGuide("fr", baseInput);

      expect(guide).toContain('No translation is available for "fr". Showing the English guide instead.');
      expect(guide).toContain("# Merge Reports — Install Guide");
      expectIsolatedCodeLine(guide, "merge-reports-0.13.0.zip");
      expectIsolatedCodeLine(guide, baseInput.folderName);
      expectIsolatedCodeLine(guide, baseInput.extensionId);
      expectIsolatedCodeLine(guide, baseInput.folderUrl);
    });
  });

  describe("renderGuideSet", () => {
    it("returns Readme.md and one INSTALL-<lang>.md per configured language", () => {
      const files = renderGuideSet(baseInput);

      expect(Object.keys(files).sort()).toEqual(["INSTALL-en.md", "INSTALL-uk.md", "Readme.md"]);
      expect(files["Readme.md"]).toBe(renderFolderReadme(baseInput));
      expect(files["INSTALL-en.md"]).toBe(renderInstallGuide("en", baseInput));
      expect(files["INSTALL-uk.md"]).toBe(renderInstallGuide("uk", baseInput));
    });

    it("uses an explicit zipFilename and falls back to packageName when displayName is omitted", () => {
      const files = renderGuideSet({
        packageName: "merge-reports",
        version: "0.14.0",
        zipFilename: "custom-package.zip",
        folderName: "custom-folder",
        folderUrl: "https://cloud.example.com/s/abc",
        extensionId: "id123",
        languages: ["en"],
      });

      const readme = files["Readme.md"];
      const enGuide = files["INSTALL-en.md"];
      expect(readme).toBeDefined();
      expect(enGuide).toBeDefined();
      if (readme !== undefined && enGuide !== undefined) {
        expect(readme).toContain("# merge-reports");
        expectIsolatedCodeLine(readme, "custom-package.zip");
        expectIsolatedCodeLine(enGuide, "custom-package.zip");
      }
    });
  });

  describe("needsGuideUpdate", () => {
    it("returns true on first publish when existing is empty", () => {
      const next = renderGuideSet(baseInput);

      expect(needsGuideUpdate({}, next)).toBe(true);
    });

    it("returns false when existing and next match identically", () => {
      const current = renderGuideSet(baseInput);
      const next = renderGuideSet({ ...baseInput });

      expect(needsGuideUpdate(current, next)).toBe(false);
    });

    it("returns true when version or any guide value changes", () => {
      const current = renderGuideSet(baseInput);

      expect(needsGuideUpdate(current, renderGuideSet({ ...baseInput, version: "0.13.1" }))).toBe(true);
      expect(
        needsGuideUpdate(
          current,
          renderGuideSet({ ...baseInput, folderUrl: "https://cloud.example.com/new-folder" }),
        ),
      ).toBe(true);
      expect(needsGuideUpdate(current, renderGuideSet({ ...baseInput, folderName: "merge-reports-next" }))).toBe(true);
      expect(needsGuideUpdate(current, renderGuideSet({ ...baseInput, extensionId: "newid" }))).toBe(true);
    });

    it("returns true when languages are added or removed", () => {
      const current = renderGuideSet(baseInput);

      expect(needsGuideUpdate(current, renderGuideSet({ ...baseInput, languages: ["en", "uk", "de"] }))).toBe(true);
      expect(needsGuideUpdate(current, renderGuideSet({ ...baseInput, languages: ["en"] }))).toBe(true);
    });
  });
});

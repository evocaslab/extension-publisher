import { describe, expect, it } from "vitest";

import { planRetention } from "./retention";

describe("planRetention", () => {
  it("keeps the newest 3 versions by default and deletes older zip+sig pairs", () => {
    const files = [
      "Readme.md",
      "INSTALL-en.md",
      "INSTALL-uk.md",
      "my-ext-1.0.0.zip",
      "my-ext-1.0.0.zip.sig",
      "my-ext-1.1.0.zip",
      "my-ext-1.1.0.zip.sig",
      "my-ext-1.2.0.zip",
      "my-ext-1.2.0.zip.sig",
      "my-ext-1.3.0.zip",
      "my-ext-1.3.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      justWrittenVersion: "1.3.0",
    });

    expect(plan).toEqual({
      keptVersions: ["1.3.0", "1.2.0", "1.1.0"],
      deleteFiles: ["my-ext-1.0.0.zip", "my-ext-1.0.0.zip.sig"],
      untouchedFiles: ["Readme.md", "INSTALL-en.md", "INSTALL-uk.md"],
    });
  });

  it("sorts by SemVer numerically rather than lexicographically (0.10.0 > 0.9.0)", () => {
    const files = [
      "my-ext-0.2.0.zip",
      "my-ext-0.2.0.zip.sig",
      "my-ext-0.9.0.zip",
      "my-ext-0.9.0.zip.sig",
      "my-ext-0.10.0.zip",
      "my-ext-0.10.0.zip.sig",
      "my-ext-0.1.0.zip",
      "my-ext-0.1.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      keep: 2,
      justWrittenVersion: "0.10.0",
    });

    expect(plan).toEqual({
      keptVersions: ["0.10.0", "0.9.0"],
      deleteFiles: [
        "my-ext-0.2.0.zip",
        "my-ext-0.2.0.zip.sig",
        "my-ext-0.1.0.zip",
        "my-ext-0.1.0.zip.sig",
      ],
      untouchedFiles: [],
    });
  });

  it("sorts SemVer prereleases correctly (1.0.0 > 1.0.0-rc.1 > 1.0.0-beta.10 > 1.0.0-beta.2)", () => {
    const files = [
      "my-ext-1.0.0-beta.2.zip",
      "my-ext-1.0.0-beta.2.zip.sig",
      "my-ext-1.0.0-beta.10.zip",
      "my-ext-1.0.0-beta.10.zip.sig",
      "my-ext-1.0.0-rc.1.zip",
      "my-ext-1.0.0-rc.1.zip.sig",
      "my-ext-1.0.0.zip",
      "my-ext-1.0.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      keep: 3,
      justWrittenVersion: "1.0.0",
    });

    expect(plan).toEqual({
      keptVersions: ["1.0.0", "1.0.0-rc.1", "1.0.0-beta.10"],
      deleteFiles: ["my-ext-1.0.0-beta.2.zip", "my-ext-1.0.0-beta.2.zip.sig"],
      untouchedFiles: [],
    });
  });

  it("clamps keep to [1, 3] (0 -> 1, 5 -> 3)", () => {
    const files = [
      "my-ext-1.0.0.zip",
      "my-ext-1.1.0.zip",
      "my-ext-1.2.0.zip",
      "my-ext-1.3.0.zip",
    ];

    expect(
      planRetention(files, {
        packageName: "my-ext",
        keep: 0,
        justWrittenVersion: "1.3.0",
      }),
    ).toEqual({
      keptVersions: ["1.3.0"],
      deleteFiles: ["my-ext-1.2.0.zip", "my-ext-1.1.0.zip", "my-ext-1.0.0.zip"],
      untouchedFiles: [],
    });

    expect(
      planRetention(files, {
        packageName: "my-ext",
        keep: 5,
        justWrittenVersion: "1.3.0",
      }),
    ).toEqual({
      keptVersions: ["1.3.0", "1.2.0", "1.1.0"],
      deleteFiles: ["my-ext-1.0.0.zip"],
      untouchedFiles: [],
    });
  });

  it("never marks justWrittenVersion for deletion even if older than kept versions", () => {
    const files = [
      "my-ext-1.0.0.zip",
      "my-ext-1.0.0.zip.sig",
      "my-ext-2.0.0.zip",
      "my-ext-2.0.0.zip.sig",
      "my-ext-3.0.0.zip",
      "my-ext-3.0.0.zip.sig",
      "my-ext-4.0.0.zip",
      "my-ext-4.0.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      keep: 2,
      justWrittenVersion: "1.0.0",
    });

    expect(plan).toEqual({
      keptVersions: ["4.0.0", "3.0.0", "1.0.0"],
      deleteFiles: ["my-ext-2.0.0.zip", "my-ext-2.0.0.zip.sig"],
      untouchedFiles: [],
    });
  });

  it("deletes orphan .zip or .zip.sig belonging to a pruned version", () => {
    const files = [
      "my-ext-1.0.0.zip",
      "my-ext-1.1.0.zip.sig",
      "my-ext-2.0.0.zip",
      "my-ext-2.0.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      keep: 1,
      justWrittenVersion: "2.0.0",
    });

    expect(plan).toEqual({
      keptVersions: ["2.0.0"],
      deleteFiles: ["my-ext-1.1.0.zip.sig", "my-ext-1.0.0.zip"],
      untouchedFiles: [],
    });
  });

  it("never matches guides, partial names, other packages, paths, or unknown extensions", () => {
    const files = [
      "Readme.md",
      "INSTALL-en.md",
      "INSTALL-uk.md",
      "my-ext-extra-1.0.0.zip",
      "other-ext-1.0.0.zip",
      "my-ext-1.0.0.zip.bak",
      "my-ext-1.0.0.tar.gz",
      "my-ext-v1.0.0.zip",
      "my-ext-01.0.0.zip",
      "subdir/my-ext-1.0.0.zip",
      "my-ext-1.0.0.zip",
      "my-ext-1.0.0.zip.sig",
    ];

    const plan = planRetention(files, {
      packageName: "my-ext",
      keep: 1,
      justWrittenVersion: "1.0.0",
    });

    expect(plan).toEqual({
      keptVersions: ["1.0.0"],
      deleteFiles: [],
      untouchedFiles: [
        "Readme.md",
        "INSTALL-en.md",
        "INSTALL-uk.md",
        "my-ext-extra-1.0.0.zip",
        "other-ext-1.0.0.zip",
        "my-ext-1.0.0.zip.bak",
        "my-ext-1.0.0.tar.gz",
        "my-ext-v1.0.0.zip",
        "my-ext-01.0.0.zip",
        "subdir/my-ext-1.0.0.zip",
      ],
    });
  });

  it("escapes dots in packageName when matching filenames", () => {
    const files = [
      "my.ext-1.0.0.zip",
      "myXext-1.0.0.zip",
      "my.ext-2.0.0.zip",
    ];

    const plan = planRetention(files, {
      packageName: "my.ext",
      keep: 1,
      justWrittenVersion: "2.0.0",
    });

    expect(plan).toEqual({
      keptVersions: ["2.0.0"],
      deleteFiles: ["my.ext-1.0.0.zip"],
      untouchedFiles: ["myXext-1.0.0.zip"],
    });
  });

  it("rejects invalid packageName values", () => {
    const invalidNames = ["", " ", "my ext", "my/ext", "my\\ext", "..", "my..ext", ".hidden", "ext*"];

    for (const packageName of invalidNames) {
      expect(() =>
        planRetention([], {
          packageName,
          justWrittenVersion: "1.0.0",
        }),
      ).toThrow(/Invalid packageName/);
    }
  });
});

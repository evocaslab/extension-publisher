import { describe, expect, it } from "vitest";

import {
  type FetchFn,
  type ReleaseAsset,
  downloadReleaseAsset,
  fetchLatestRelease,
  findPackageReleasePair,
} from "./github";

interface RecordedRequest {
  url: string;
  method: string | undefined;
  headers: Headers;
}

function mockFetch(handler: (req: RecordedRequest) => Response): {
  fetchFn: FetchFn;
  requests: RecordedRequest[];
} {
  const requests: RecordedRequest[] = [];
  const fetchFn: FetchFn = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const req: RecordedRequest = {
      url,
      method: init?.method,
      headers: new Headers(init?.headers),
    };
    requests.push(req);
    return Promise.resolve(handler(req));
  };
  return { fetchFn, requests };
}

function jsonResponse(body: unknown, status = 200, statusText = "OK"): Response {
  return new Response(JSON.stringify(body), {
    status,
    statusText,
    headers: { "Content-Type": "application/json" },
  });
}

const samplePayload = {
  tag_name: "v1.2.0",
  name: "Release 1.2.0",
  html_url: "https://github.com/example-org/example-tool/releases/tag/v1.2.0",
  assets: [
    {
      id: 101,
      name: "merge-reports-1.2.0.zip",
      url: "https://api.github.com/repos/example-org/example-tool/releases/assets/101",
      size: 4096,
      browser_download_url:
        "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip",
    },
    {
      id: 102,
      name: "merge-reports-1.2.0.zip.sig",
      url: "https://api.github.com/repos/example-org/example-tool/releases/assets/102",
      size: 64,
      browser_download_url:
        "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip.sig",
    },
  ],
};

describe("fetchLatestRelease", () => {
  it("fetches a public repository release without an Authorization header", async () => {
    const { fetchFn, requests } = mockFetch(() => jsonResponse(samplePayload));

    const release = await fetchLatestRelease({
      owner: "example-org",
      repo: "example-tool",
      fetchFn,
    });

    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe("https://api.github.com/repos/example-org/example-tool/releases/latest");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[0]?.headers.get("Accept")).toBe("application/vnd.github+json");
    expect(requests[0]?.headers.get("X-GitHub-Api-Version")).toBe("2022-11-28");
    expect(requests[0]?.headers.has("Authorization")).toBe(false);

    expect(release).toEqual({
      tagName: "v1.2.0",
      name: "Release 1.2.0",
      htmlUrl: "https://github.com/example-org/example-tool/releases/tag/v1.2.0",
      assets: [
        {
          id: 101,
          name: "merge-reports-1.2.0.zip",
          url: "https://api.github.com/repos/example-org/example-tool/releases/assets/101",
          size: 4096,
          browserDownloadUrl:
            "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip",
        },
        {
          id: 102,
          name: "merge-reports-1.2.0.zip.sig",
          url: "https://api.github.com/repos/example-org/example-tool/releases/assets/102",
          size: 64,
          browserDownloadUrl:
            "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip.sig",
        },
      ],
    });
  });

  it("sends Bearer token for private repositories and omits blank tokens", async () => {
    const withToken = mockFetch(() => jsonResponse(samplePayload));
    await fetchLatestRelease({
      owner: "example-org",
      repo: "private-tool",
      token: "github_pat_secret",
      fetchFn: withToken.fetchFn,
    });
    expect(withToken.requests[0]?.headers.get("Authorization")).toBe("Bearer github_pat_secret");

    const blankToken = mockFetch(() => jsonResponse({ ...samplePayload, name: null }));
    const release = await fetchLatestRelease({
      owner: "example-org",
      repo: "public-tool",
      token: "   ",
      fetchFn: blankToken.fetchFn,
    });
    expect(blankToken.requests[0]?.headers.has("Authorization")).toBe(false);
    expect(release.name).toBe("");
  });

  it("supports a custom HTTPS apiBaseUrl", async () => {
    const { fetchFn, requests } = mockFetch(() => jsonResponse(samplePayload));
    await fetchLatestRelease({
      owner: "example-org",
      repo: "example-tool",
      apiBaseUrl: "https://ghe.example.com/api/v3/",
      fetchFn,
    });
    expect(requests[0]?.url).toBe("https://ghe.example.com/api/v3/repos/example-org/example-tool/releases/latest");
  });

  it.each([
    { status: 401, statusText: "Unauthorized" },
    { status: 404, statusText: "Not Found" },
    { status: 500, statusText: "Internal Server Error" },
  ])("throws on HTTP $status response", async ({ status, statusText }) => {
    const { fetchFn } = mockFetch(() => jsonResponse({ message: statusText }, status, statusText));
    await expect(
      fetchLatestRelease({
        owner: "example-org",
        repo: "example-tool",
        fetchFn,
      }),
    ).rejects.toThrow(new RegExp(String(status)));
  });

  it("rejects malformed release JSON payloads", async () => {
    const { fetchFn } = mockFetch(() => jsonResponse({ tag_name: "v1.0.0", assets: "not-an-array" }));
    await expect(
      fetchLatestRelease({
        owner: "example-org",
        repo: "example-tool",
        fetchFn,
      }),
    ).rejects.toThrow(/Invalid GitHub release payload/);
  });

  it.each(["", "a/b", "a\\b", "..", "a..b", ".", "my org", "repo\n", "bad\u0000char", "bad\u007fchar"])(
    "rejects invalid owner or repo: %j",
    async (badValue) => {
      const { fetchFn } = mockFetch(() => jsonResponse(samplePayload));
      await expect(fetchLatestRelease({ owner: badValue, repo: "valid-repo", fetchFn })).rejects.toThrow(
        /Invalid GitHub owner/,
      );
      await expect(fetchLatestRelease({ owner: "valid-owner", repo: badValue, fetchFn })).rejects.toThrow(
        /Invalid GitHub repo/,
      );
    },
  );

  it.each(["http://api.github.com", "ftp://api.github.com", "not-a-url", ""])(
    "rejects non-HTTPS or invalid apiBaseUrl: %j",
    async (badUrl) => {
      const { fetchFn } = mockFetch(() => jsonResponse(samplePayload));
      await expect(
        fetchLatestRelease({
          owner: "example-org",
          repo: "example-tool",
          apiBaseUrl: badUrl,
          fetchFn,
        }),
      ).rejects.toThrow(/HTTPS|Invalid GitHub API base URL/);
    },
  );
});

describe("findPackageReleasePair", () => {
  const zipAsset: ReleaseAsset = {
    id: 1,
    name: "merge-reports-1.2.0.zip",
    url: "https://api.github.com/repos/example-org/example-tool/releases/assets/1",
    size: 100,
    browserDownloadUrl: "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip",
  };
  const sigAsset: ReleaseAsset = {
    id: 2,
    name: "merge-reports-1.2.0.zip.sig",
    url: "https://api.github.com/repos/example-org/example-tool/releases/assets/2",
    size: 64,
    browserDownloadUrl:
      "https://github.com/example-org/example-tool/releases/download/v1.2.0/merge-reports-1.2.0.zip.sig",
  };
  const betaZip: ReleaseAsset = {
    ...zipAsset,
    id: 3,
    name: "merge-reports-1.2.0-beta.zip",
  };
  const otherZip: ReleaseAsset = {
    ...zipAsset,
    id: 4,
    name: "other-tool-1.2.0.zip",
  };

  it("finds the exact zip and sig pair and ignores non-matching assets", () => {
    const result = findPackageReleasePair([betaZip, otherZip, sigAsset, zipAsset], "merge-reports");
    expect(result).toEqual({
      ok: true,
      pair: {
        version: "1.2.0",
        zip: zipAsset,
        sig: sigAsset,
      },
    });
  });

  it("picks the newest semver pair when multiple versions are present", () => {
    const olderZip: ReleaseAsset = { ...zipAsset, id: 10, name: "merge-reports-1.1.9.zip" };
    const olderSig: ReleaseAsset = { ...sigAsset, id: 11, name: "merge-reports-1.1.9.zip.sig" };
    const result = findPackageReleasePair([olderZip, olderSig, zipAsset, sigAsset], "merge-reports");
    expect(result).toEqual({
      ok: true,
      pair: {
        version: "1.2.0",
        zip: zipAsset,
        sig: sigAsset,
      },
    });
  });

  it("returns a structured error naming the missing .sig file when signature is absent", () => {
    const result = findPackageReleasePair([zipAsset, betaZip], "merge-reports");
    expect(result).toEqual({
      ok: false,
      error: {
        code: "MISSING_SIG",
        message: "Missing signature file: merge-reports-1.2.0.zip.sig",
        missingFile: "merge-reports-1.2.0.zip.sig",
        version: "1.2.0",
      },
    });
  });

  it("returns a structured error naming the missing .zip file when archive is absent", () => {
    const result = findPackageReleasePair([sigAsset], "merge-reports");
    expect(result).toEqual({
      ok: false,
      error: {
        code: "MISSING_ZIP",
        message: "Missing release asset: merge-reports-1.2.0.zip",
        missingFile: "merge-reports-1.2.0.zip",
        version: "1.2.0",
      },
    });
  });

  it("returns NO_MATCHING_ASSETS when no matching files exist", () => {
    const result = findPackageReleasePair([betaZip, otherZip], "merge-reports");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NO_MATCHING_ASSETS");
    }
  });
});

describe("downloadReleaseAsset", () => {
  it("downloads asset bytes with octet-stream Accept header and Bearer token", async () => {
    const payload = new Uint8Array([1, 2, 3, 4, 5]);
    const { fetchFn, requests } = mockFetch(() => new Response(payload, { status: 200, statusText: "OK" }));

    const bytes = await downloadReleaseAsset({
      assetApiUrl: "https://api.github.com/repos/example-org/example-tool/releases/assets/101",
      token: "github_pat_private",
      fetchFn,
    });

    expect(bytes).toEqual(payload);
    expect(requests[0]?.headers.get("Accept")).toBe("application/octet-stream");
    expect(requests[0]?.headers.get("Authorization")).toBe("Bearer github_pat_private");
  });

  it("omits Authorization header for public repos", async () => {
    const { fetchFn, requests } = mockFetch(() => new Response(new Uint8Array([9]), { status: 200 }));
    await downloadReleaseAsset({
      assetApiUrl: "https://api.github.com/repos/example-org/example-tool/releases/assets/101",
      fetchFn,
    });
    expect(requests[0]?.headers.has("Authorization")).toBe(false);
  });

  it("accepts asset URLs matching a configured HTTPS apiBaseUrl", async () => {
    const { fetchFn, requests } = mockFetch(() => new Response(new Uint8Array([7, 8]), { status: 200 }));
    const bytes = await downloadReleaseAsset({
      assetApiUrl: "https://ghe.example.com/api/v3/repos/example-org/example-tool/releases/assets/101",
      apiBaseUrl: "https://ghe.example.com/api/v3",
      fetchFn,
    });
    expect(bytes).toEqual(new Uint8Array([7, 8]));
    expect(requests[0]?.url).toBe("https://ghe.example.com/api/v3/repos/example-org/example-tool/releases/assets/101");
  });

  it.each([
    "http://api.github.com/repos/example-org/example-tool/releases/assets/101",
    "https://evil.example.com/repos/example-org/example-tool/releases/assets/101",
    "not-a-url",
  ])("rejects invalid or non-matching asset URL: %s", async (badUrl) => {
    const { fetchFn } = mockFetch(() => new Response(new Uint8Array([1]), { status: 200 }));
    await expect(downloadReleaseAsset({ assetApiUrl: badUrl, fetchFn })).rejects.toThrow(
      /HTTPS|Invalid GitHub asset URL|host must match/,
    );
  });

  it.each([401, 404, 500])("throws on HTTP %i error", async (status) => {
    const { fetchFn } = mockFetch(() => new Response("error", { status, statusText: "Error" }));
    await expect(
      downloadReleaseAsset({
        assetApiUrl: "https://api.github.com/repos/example-org/example-tool/releases/assets/101",
        fetchFn,
      }),
    ).rejects.toThrow(new RegExp(String(status)));
  });
});

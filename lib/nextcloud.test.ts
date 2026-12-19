import { describe, expect, it } from "vitest";

import {
  deleteFile,
  ensureFolder,
  type FetchLike,
  getFileBytes,
  isReadOnlySharePermissions,
  listFolder,
  type NextcloudContext,
  parseFolderUrl,
  putFileIfAbsent,
  putFileOverwrite,
} from "./nextcloud";

interface RecordedCall {
  url: string;
  init: RequestInit | undefined;
}

function mockClient(handler: (url: string, init: RequestInit | undefined) => Response | Promise<Response>): {
  ctx: NextcloudContext;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchMock: FetchLike = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve(handler(url, init));
  };
  return {
    ctx: {
      davBaseUrl: "https://cloud.example.com/remote.php/dav/files/me",
      requestToken: "tok-secret-session",
      fetch: fetchMock,
    },
    calls,
  };
}

function expectSessionHeaders(init: RequestInit | undefined): void {
  expect(init?.credentials).toBe("same-origin");
  const headers = new Headers(init?.headers);
  expect(headers.get("requesttoken")).toBe("tok-secret-session");
  expect(headers.get("X-Requested-With")).toBe("XMLHttpRequest");
  expect(headers.get("OCS-APIRequest")).toBe("true");
}

describe("parseFolderUrl", () => {
  it("parses a root Nextcloud WebDAV folder URL", () => {
    expect(parseFolderUrl("https://cloud.example.com/remote.php/dav/files/me/Extensions/merge-reports")).toEqual({
      origin: "https://cloud.example.com",
      basePath: "",
      davBaseUrl: "https://cloud.example.com/remote.php/dav/files/me",
      user: "me",
      folderPath: "Extensions/merge-reports",
    });
  });

  it("parses a subpath Nextcloud WebDAV URL with encoded segments and trailing slash", () => {
    expect(
      parseFolderUrl("https://cloud.example.com/nc/remote.php/dav/files/alice%40example.com/My%20Tools/"),
    ).toEqual({
      origin: "https://cloud.example.com",
      basePath: "/nc",
      davBaseUrl: "https://cloud.example.com/nc/remote.php/dav/files/alice%40example.com",
      user: "alice@example.com",
      folderPath: "My Tools",
    });
  });

  it("parses a user root WebDAV URL", () => {
    expect(parseFolderUrl("https://cloud.example.com/remote.php/dav/files/alice")).toEqual({
      origin: "https://cloud.example.com",
      basePath: "",
      davBaseUrl: "https://cloud.example.com/remote.php/dav/files/alice",
      user: "alice",
      folderPath: "",
    });
  });

  it("rejects non-HTTPS, invalid, and non-WebDAV URLs", () => {
    expect(() => parseFolderUrl("http://cloud.example.com/remote.php/dav/files/me/Tools")).toThrow(/HTTPS/);
    expect(() => parseFolderUrl("not-a-url")).toThrow(/Invalid folder URL/);
    expect(() => parseFolderUrl("https://cloud.example.com/apps/files/")).toThrow(/\/remote\.php\/dav\/files\//);
  });
});

describe("ensureFolder", () => {
  it("sends MKCOL with session headers and accepts 201 and 405", async () => {
    for (const status of [201, 405]) {
      const { ctx, calls } = mockClient(() => new Response(null, { status }));
      await expect(ensureFolder(ctx, "Extensions/merge-reports")).resolves.toBeUndefined();
      expect(calls).toHaveLength(1);
      const call = calls[0];
      expect(call?.url).toBe("https://cloud.example.com/remote.php/dav/files/me/Extensions/merge-reports");
      expect(call?.init?.method).toBe("MKCOL");
      expectSessionHeaders(call?.init);
    }
  });

  it("throws on unexpected MKCOL status or traversal segments", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 403 }));
    await expect(ensureFolder(ctx, "Extensions/merge-reports")).rejects.toThrow(/403/);
    await expect(ensureFolder(ctx, "Extensions/../secret")).rejects.toThrow(/Invalid WebDAV path segment/);
  });
});

describe("listFolder", () => {
  it("sends PROPFIND Depth: 1 and parses direct children without the folder itself", async () => {
    const xml = [
      '<?xml version="1.0" encoding="utf-8"?>',
      '<d:multistatus xmlns:d="DAV:">',
      "  <d:response>",
      "    <d:href>/remote.php/dav/files/me/Extensions/merge-reports/</d:href>",
      "    <d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat>",
      "  </d:response>",
      "  <d:response>",
      "    <d:href>/remote.php/dav/files/me/Extensions/merge-reports/merge-reports-1.2.0.zip</d:href>",
      "    <d:propstat>",
      "      <d:prop>",
      "        <d:getcontentlength>4096</d:getcontentlength>",
      "        <d:getetag>&quot;abc123&quot;</d:getetag>",
      "      </d:prop>",
      "    </d:propstat>",
      "  </d:response>",
      "  <D:response>",
      "    <D:href>https://cloud.example.com/remote.php/dav/files/me/Extensions/merge-reports/My%20Guide.md</D:href>",
      "    <D:propstat>",
      "      <D:prop>",
      "        <D:getcontentlength>512</D:getcontentlength>",
      "      </D:prop>",
      "    </D:propstat>",
      "  </D:response>",
      "  <response>",
      "    <href>/remote.php/dav/files/me/Extensions/merge-reports/subfolder/</href>",
      "    <propstat><prop><resourcetype><collection/></resourcetype></prop></propstat>",
      "  </response>",
      "</d:multistatus>",
    ].join("\n");

    const { ctx, calls } = mockClient(() => new Response(xml, { status: 207 }));
    const entries = await listFolder(ctx, "Extensions/merge-reports");

    expect(calls).toHaveLength(1);
    const call = calls[0];
    expect(call?.init?.method).toBe("PROPFIND");
    expectSessionHeaders(call?.init);
    expect(new Headers(call?.init?.headers).get("Depth")).toBe("1");

    expect(entries).toEqual([
      { name: "merge-reports-1.2.0.zip", size: 4096, etag: '"abc123"' },
      { name: "My Guide.md", size: 512 },
      { name: "subfolder", size: 0 },
    ]);
  });

  it("throws when PROPFIND returns an error status", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 404 }));
    await expect(listFolder(ctx, "Extensions/missing")).rejects.toThrow(/404/);
  });
});

describe("putFileIfAbsent", () => {
  it("sends PUT with If-None-Match: * and returns created on 201/204", async () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    for (const status of [201, 204]) {
      const { ctx, calls } = mockClient(() => new Response(null, { status }));
      const result = await putFileIfAbsent(ctx, "Extensions/merge-reports/tool-1.0.0.zip", payload);
      expect(result).toEqual({ status: "created" });

      const call = calls[0];
      expect(call?.init?.method).toBe("PUT");
      expectSessionHeaders(call?.init);
      expect(new Headers(call?.init?.headers).get("If-None-Match")).toBe("*");
      expect(call?.init?.body).toBeInstanceOf(Uint8Array);
    }
  });

  it("returns exists on 412 without throwing", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 412 }));
    await expect(putFileIfAbsent(ctx, "Extensions/merge-reports/tool-1.0.0.zip", new Uint8Array([1]))).resolves.toEqual({
      status: "exists",
    });
  });

  it("throws on unexpected status", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 500 }));
    await expect(putFileIfAbsent(ctx, "Extensions/merge-reports/tool-1.0.0.zip", new Uint8Array([1]))).rejects.toThrow(
      /500/,
    );
  });
});

describe("putFileOverwrite", () => {
  it("sends PUT without If-None-Match for text and binary guide files", async () => {
    const { ctx, calls } = mockClient(() => new Response(null, { status: 204 }));
    await expect(putFileOverwrite(ctx, "Extensions/merge-reports/Readme.md", "# Guide\n")).resolves.toBeUndefined();
    await expect(
      putFileOverwrite(ctx, "Extensions/merge-reports/INSTALL-uk.md", new Uint8Array([0x23, 0x20])),
    ).resolves.toBeUndefined();

    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.init?.method).toBe("PUT");
      expectSessionHeaders(call.init);
      expect(new Headers(call.init?.headers).has("If-None-Match")).toBe(false);
    }
  });

  it("throws on error status", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 403 }));
    await expect(putFileOverwrite(ctx, "Extensions/merge-reports/Readme.md", "# Guide")).rejects.toThrow(/403/);
  });
});

describe("getFileBytes", () => {
  it("returns downloaded bytes as Uint8Array", async () => {
    const expected = new Uint8Array([10, 20, 30, 40]);
    const { ctx, calls } = mockClient(() => new Response(expected, { status: 200 }));
    const actual = await getFileBytes(ctx, "Extensions/merge-reports/tool-1.0.0.zip");
    expect(actual).toEqual(expected);
    expect(calls[0]?.init?.method).toBe("GET");
    expectSessionHeaders(calls[0]?.init);
  });

  it("throws on error status", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 404 }));
    await expect(getFileBytes(ctx, "Extensions/merge-reports/missing.zip")).rejects.toThrow(/404/);
  });
});

describe("deleteFile", () => {
  it("accepts 204 and 404", async () => {
    for (const status of [204, 404]) {
      const { ctx, calls } = mockClient(() => new Response(null, { status }));
      await expect(deleteFile(ctx, "Extensions/merge-reports/tool-0.9.0.zip")).resolves.toBeUndefined();
      expect(calls[0]?.init?.method).toBe("DELETE");
      expectSessionHeaders(calls[0]?.init);
    }
  });

  it("throws on unexpected status", async () => {
    const { ctx } = mockClient(() => new Response(null, { status: 500 }));
    await expect(deleteFile(ctx, "Extensions/merge-reports/tool-0.9.0.zip")).rejects.toThrow(/500/);
  });
});

describe("isReadOnlySharePermissions", () => {
  it("accepts read (1) and Nextcloud 35 read+share (17)", () => {
    expect(isReadOnlySharePermissions(1)).toBe(true);
    expect(isReadOnlySharePermissions(17)).toBe(true);
  });

  it("rejects missing read bit, write bits (2/4/8), and invalid numbers", () => {
    expect(isReadOnlySharePermissions(0)).toBe(false);
    expect(isReadOnlySharePermissions(16)).toBe(false);
    expect(isReadOnlySharePermissions(3)).toBe(false);
    expect(isReadOnlySharePermissions(5)).toBe(false);
    expect(isReadOnlySharePermissions(9)).toBe(false);
    expect(isReadOnlySharePermissions(19)).toBe(false);
    expect(isReadOnlySharePermissions(31)).toBe(false);
    expect(isReadOnlySharePermissions(-1)).toBe(false);
    expect(isReadOnlySharePermissions(1.5)).toBe(false);
    expect(isReadOnlySharePermissions(Number.NaN)).toBe(false);
  });
});

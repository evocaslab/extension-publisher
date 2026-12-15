// Spike: does the signed-in browser session alone allow PROPFIND, PUT (If-None-Match), DELETE, an OCS read-only share
// and a rich-workspace Readme.md in Nextcloud? Requests run inside the page (same origin, session cookie, request
// token), the same way a content script or a background worker with host permissions sends them.
// Usage: node nextcloud-session.mjs <playwright-core dir> <chromium binary> <base url> <user> <password> <shot.png>
import { createRequire } from "node:module";

const [pwDir, chromiumPath, base, user, password, shot] = process.argv.slice(2);
const { chromium } = createRequire(pwDir + "/")("playwright-core");

const browser = await chromium.launch({ executablePath: chromiumPath });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${base}/login`);
await page.fill("input[name=user]", user);
await page.fill("input[name=password]", password);
await page.click("button[type=submit]");
await page.waitForURL(/\/apps\//);

const results = [];
const call = async (name, spec) => {
  const r = await page.evaluate(async ({ spec, user }) => {
    const token = document.head.dataset.requesttoken;
    const res = await fetch(spec.url.replace("{u}", user), {
      method: spec.method,
      headers: { requesttoken: token, "X-Requested-With": "XMLHttpRequest", "OCS-APIRequest": "true", ...spec.headers },
      body: spec.body,
      credentials: "same-origin",
    });
    return { status: res.status, text: (await res.text()).slice(0, 2000) };
  }, { spec, user });
  results.push({ name, ...r });
  const perm = /"permissions":(\d+)/.exec(r.text);
  console.log(name, r.status, perm ? `permissions=${perm[1]}` : r.text.replace(/\s+/g, " ").slice(0, 120));
  return r;
};
const dav = `/remote.php/dav/files/{u}`;
const folder = `${dav}/spike-ext`;

await call("DELETE leftover folder (rerun)", { method: "DELETE", url: folder });
await call("MKCOL folder", { method: "MKCOL", url: folder });
await call("PROPFIND depth1", {
  method: "PROPFIND", url: folder, headers: { Depth: "1", "Content-Type": "application/xml" },
  body: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getcontentlength/><d:getetag/></d:prop></d:propfind>',
});
await call("PUT new (If-None-Match *)", { method: "PUT", url: `${folder}/pkg-1.0.0.zip`, headers: { "If-None-Match": "*" }, body: "zip-bytes" });
await call("PUT again (If-None-Match *, must fail 412)", { method: "PUT", url: `${folder}/pkg-1.0.0.zip`, headers: { "If-None-Match": "*" }, body: "other" });
await call("PUT signature", { method: "PUT", url: `${folder}/pkg-1.0.0.zip.sig`, headers: { "If-None-Match": "*" }, body: "sig" });
await call("GET read back", { method: "GET", url: `${folder}/pkg-1.0.0.zip` });
await call("PUT Readme.md", {
  method: "PUT", url: `${folder}/Readme.md`,
  body: "# Spike extension\n\nCurrent version: 1.0.0\n\n- English guide: INSTALL-en.md\n",
});
await call("OCS share permissions=1", {
  method: "POST", url: "/ocs/v2.php/apps/files_sharing/api/v1/shares?format=json",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ path: "/spike-ext", shareType: 3, permissions: 1 }),
});
await call("DELETE sig", { method: "DELETE", url: `${folder}/pkg-1.0.0.zip.sig` });
await call("DELETE zip", { method: "DELETE", url: `${folder}/pkg-1.0.0.zip` });
await call("PROPFIND after delete", { method: "PROPFIND", url: folder, headers: { Depth: "1" } });

// Negative control: without the request token the session cookie alone.
const noToken = await page.evaluate(async (u) => {
  const res = await fetch(`/remote.php/dav/files/${u}/spike-ext/nt.txt`, { method: "PUT", body: "x", credentials: "same-origin" });
  return res.status;
}, user);
console.log("PUT without requesttoken or X-Requested-With:", noToken);
results.push({ name: "PUT no token/header", status: noToken });

await page.goto(`${base}/apps/files/files?dir=/spike-ext`);
await page.waitForTimeout(4000);
await page.waitForTimeout(1500);
await page.screenshot({ path: shot });
const rich = await page.locator(".text-editor, .rich-workspace, [class*=richWorkspace]").count();
console.log("rich workspace elements:", rich);
await browser.close();

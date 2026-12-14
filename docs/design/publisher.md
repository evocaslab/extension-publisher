# Design: publishing extension releases into Nextcloud folders

The publisher designed here is Shelfkeeper. It is used for several tools; the cases below are browser extensions, the
first of them, and a tool qualifies when its release holds `<package>-<version>.zip` and `.zip.sig`.

Question: how should a new release of a self-hosted browser extension (`<package>-<version>.zip` and its
`<package>-<version>.zip.sig`) reach a chosen Nextcloud folder, with old packages cleaned up, for several extensions
each with its own folder, including extensions whose source repositories are private? Checked 2026-12-14.

Scope: getting the two files from a GitHub release into the folder the installed copies read their updates from. Out:
signing (the release workflow signs, never the publisher) and publishing to browser stores. Confidence: medium (the
official docs were read; nothing has run against a real server yet).

## Answer

- **A separate publisher extension** watches GitHub releases with a read-only token per repository and writes into
  Nextcloud through the browser's signed-in session. It checks each package's signature with that extension's public
  key before it writes. No Nextcloud secret exists anywhere.
- **Main trade-off:** it publishes only while a browser with the publisher runs and is signed in to Nextcloud, and the
  GitHub tokens sit in browser storage. In exchange there is no app password (which cannot be limited to one folder)
  and the Nextcloud server need not be reachable from GitHub's runners.
- **Cleanup** deletes only files whose whole name is `<package>-<semver>.zip` or `<package>-<semver>.zip.sig` for that
  entry's package name, keeps the newest N versions (default 3, at most 3, at least 1, never the one just written),
  deletes a zip and its signature together, and runs only after the new pair was read back.

## Constraints this design starts from

| Constraint | Effect |
| --- | --- |
| The Nextcloud server is not reachable from GitHub | Nothing in CI can write to the folder. |
| Nextcloud app passwords are not allowed | No stored password on a laptop either; the signed-in browser session is the only way in. |
| Keep at most 3 versions | `keep` defaults to 3, maximum 3 in the settings form. |
| One folder per extension | One settings entry per extension, each with its own folder address. |
| Install guides for people who are not engineers, in configurable languages | Guide files in each folder, English and Ukrainian by default, with every value to copy on its own line. |
| The publisher account reads and writes; everyone else reads only | Read-only shares (permission 1). |
| Parts may be reused by other extensions | The Nextcloud client, the package check and the cleanup rule are separate modules with no deployment-specific names. |

## Can an extension change the Nextcloud pages?

Yes, within limits.

- **The page's interface: yes, in that browser only.** A content script whose match pattern covers the server's origin
  runs in the page and can read and change its DOM [10]; host permissions also let the extension call the server from
  its background worker [8]. Other users and other browsers see nothing: it is a view, not a change to the server.
- **The content: yes, as the signed-in user, never more.** Requests carry the user's session, so the extension can do
  what that user may do: create, change and delete files, set shares, edit a folder's `Readme.md`. Server rights still
  apply; a read-only share stays read-only.
- **Limits.** Content scripts run in an isolated world: they share the DOM, not the page's JavaScript [10]. Nextcloud
  sends a strict content security policy, so code injected into the page's own world is blocked. Nextcloud's markup
  changes between versions, so DOM changes break on upgrades. An administrator can block extensions on a host by
  browser policy.
- **So:** prefer Nextcloud's own features over DOM changes. A folder's `Readme.md` is shown to every user above the
  file list by the Text app [11], with no extension on their side.

## Folders, shares and guide files

- **One folder per extension**, owned by the publisher account (read and write), shared with users or groups through
  the OCS share API with `permissions=1` (read only; the bits are 1 read, 2 update, 4 create, 8 delete, 16 share) [12].
  The publisher can create those shares with the session (`OCS-APIRequest: true`, the session cookies and the request
  token) or show the exact share settings to click. Default: show; never create shares unasked.
- **Guide files**, written on the first publish and rewritten when a value changes:
  - `Readme.md`: shown above the file list when the Text app's rich workspace is on [11]; the current version and one
    line per language linking the full guides. An admin can turn rich workspaces off, so the guides are files too.
  - `INSTALL-<lang>.md` (for example `INSTALL-en.md`, `INSTALL-uk.md`), one per configured language: what the
    extension does, how to download and unpack the zip, open the browser's extensions page, turn on developer mode,
    load the folder, and set the update folder in the extension's settings. Each value to copy (folder name, folder
    address, extension id) sits in its own code line.
  - The texts are templates in this repository, reviewed like code; the cleanup rule never touches them.
- **Languages** are a setting per entry, default English and Ukrainian.

## Where each secret lives

| Secret | Where |
| --- | --- |
| Release signing key | The extension's own release workflow (a GitHub environment secret); the publisher never sees it. |
| Signature public key | The publisher's settings entry for that extension. |
| Nextcloud write access | None stored: the signed-in tab's session cookies and request token. |
| GitHub read access | A fine-grained token per repository, Contents: read, in `storage.local`; a switch keeps it only in `storage.session`. |

Facts behind the table:

- A Nextcloud app password is per device and revocable [1][2]; neither the user manual nor the WebDAV docs offer a
  folder scope [1][3], so it would grant the whole account.
- WebDAV accepts Basic auth or session cookies; non-GET requests need `X-Requested-With: XMLHttpRequest`; `PUT`
  overwrites; `DELETE` on a folder is recursive [3].
- A fine-grained token can be limited to selected repositories and set to read [4]; releases and their assets need
  Contents: read [5]. An asset of a private repository downloads with `Accept: application/octet-stream` [6].
- Chrome advises `storage.session` (memory only) for sensitive data [9]; `storage.local` is on disk.

## Options

| Option | Verdict |
| --- | --- |
| A. A step in each release workflow, WebDAV with an app password | Out: GitHub cannot reach the server, and app passwords are not allowed. |
| B. A local command with an app password (`rclone` or `curl`) | Out: app passwords are not allowed, and it is a manual step after every release. |
| C. A publisher browser extension using the signed-in session | **Chosen.** |
| A public share link with upload rights | Out for now: deletes through public links were reported failing on one server version [13] (weak). |

How C works: a small extension with a list of entries `{repository, package name, public key, folder address, keep N,
token, languages}`. On a schedule and on **Check now** it asks each repository for its latest release, downloads the
zip and signature with the entry's token, verifies the signature (verify only; it holds no private key), compares with
the folder, writes with `PUT` and `If-None-Match: *`, reads back, then cleans up. The first run per entry and every
delete are shown and confirmed; later publishes can be automatic per entry.

## What cleanup may delete

One function with unit tests:

1. List the folder with `PROPFIND` `Depth: 1`: direct children only, never subfolders.
2. Candidates match exactly `^<package>-(\d+)\.(\d+)\.(\d+)\.zip(\.sig)?$`, with `<package>` escaped. Any other name
   (guide files, another extension's packages, a `-beta` suffix) is never touched.
3. Group by version; sort by semantic version, not by name or date.
4. Keep the newest N versions and always the version just published.
5. Delete the zip and signature of each older version together; a lone old file goes too.
6. Write the signature first, then the zip; read both back; never delete when the read-back failed.
7. Report each deleted name. Nextcloud normally moves deleted files to the trash bin for at least 30 days [7].

## Build order

1. Spike: from an extension, against a throwaway Nextcloud container, prove the session can `PROPFIND`, `PUT`,
   `DELETE`, create a read-only share through OCS, and that `Readme.md` shows as a rich workspace; record the version.
2. Skeleton: WXT and Vue, the gate, settings entries, a token per entry.
3. The cleanup rule and the shared modules (Nextcloud client, signature check).
4. GitHub watch: latest release, private asset download, signature check.
5. Write and cleanup, with an end-to-end test against the throwaway container.
6. Folders and shares: the share check, settings shown or created on request.
7. Install guides from templates, languages per entry.
8. Schedule, **Check now** and a status per entry.

## Not found

- No official Nextcloud page on scoping an app password to a folder; the claim rests on its absence in the manuals.
- No official page on WebDAV or OCS calls from a browser extension with the session cookie and request token; the OCS
  overview names session cookies as an accepted login and `OCS-APIRequest` as the CSRF answer [14]. The spike checks it.

Checked on 2026-12-14. Re-check: in 6 months (GitHub token rules, Nextcloud versions).

## Sources

1. Nextcloud user manual, "Manage connected browsers and devices": <https://docs.nextcloud.com/server/latest/user_manual/en/session_management.html>
2. Nextcloud developer manual, Login Flow: <https://docs.nextcloud.com/server/latest/developer_manual/client_apis/LoginFlow/index.html>
3. Nextcloud developer manual, WebDAV basic APIs: <https://docs.nextcloud.com/server/latest/developer_manual/client_apis/WebDAV/basic.html>
4. GitHub Docs, "Managing your personal access tokens": <https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens>
5. GitHub Docs, "Permissions required for fine-grained personal access tokens": <https://docs.github.com/en/rest/authentication/permissions-required-for-fine-grained-personal-access-tokens>
6. GitHub Docs, REST release assets: <https://docs.github.com/en/rest/releases/assets>
7. Nextcloud user manual, deleted file management: <https://docs.nextcloud.com/server/latest/user_manual/en/files/deleted_file_management.html>
8. Chrome for Developers, "Cross-origin network requests": <https://developer.chrome.com/docs/extensions/develop/concepts/network-requests>
9. Chrome for Developers, `chrome.storage`: <https://developer.chrome.com/docs/extensions/reference/api/storage>
10. Chrome for Developers, "Content scripts": <https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts>
11. Nextcloud forum, "Disable the Readme editor in folder header" (weak): <https://help.nextcloud.com/t/disable-the-readme-editor-in-folder-header/73590>
12. Nextcloud developer manual, OCS Share API: <https://docs.nextcloud.com/server/latest/developer_manual/client_apis/OCS/ocs-share-api.html>
13. Nextcloud forum, deletes failing in public links with edit rights (weak): <https://help.nextcloud.com/t/after-updating-to-nextcloud-33-0-2-docker-i-cannot-delete-folders-or-files-in-resources-shared-via-public-links-with-edit-permissions/243180>
14. Nextcloud developer manual, OCS APIs overview: <https://docs.nextcloud.com/server/stable/developer_manual/client_apis/OCS/ocs-api-overview.html>

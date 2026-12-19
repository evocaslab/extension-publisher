# Spike: Nextcloud with the browser session (build step 0)

Run 2026-12-15 against a throwaway container, `nextcloud:latest` = **Nextcloud 35.0.4** (SQLite, admin user, first-run
wizard app disabled so its modal does not cover the screenshot). Script: [spike/nextcloud-session.mjs](../../spike/nextcloud-session.mjs).

## Method

Playwright (Chromium) signs in through the login form, then sends every request with `fetch()` inside the signed-in
page: same origin, `credentials: same-origin`, header `requesttoken` (read from `document.head.dataset.requesttoken`),
`X-Requested-With: XMLHttpRequest`, `OCS-APIRequest: true`. A content script on the server's origin sends the same
requests. A background worker with host permissions adds only the cross-origin step and was not tested here.

## Results

| Call | Result |
| --- | --- |
| `MKCOL /remote.php/dav/files/<user>/spike-ext` | 201 |
| `PROPFIND` `Depth: 1` on the folder | 207 |
| `PUT` `pkg-1.0.0.zip` with `If-None-Match: *` (new file) | 201 |
| same `PUT` again with `If-None-Match: *` | **412** `PreconditionFailed`, file untouched |
| `PUT` `pkg-1.0.0.zip.sig`, `GET` of the zip | 201, 200 with the bytes written |
| `PUT` `Readme.md` | 201 |
| `POST /ocs/v2.php/apps/files_sharing/api/v1/shares` JSON `{path, shareType: 3, permissions: 1}` | 200, share created |
| `DELETE` of the `.sig` and the `.zip` | 204, 204; later `PROPFIND` lists only `Readme.md` |
| `PUT` with the session cookie only (no `requesttoken`, no `X-Requested-With`) | **401** |

## Findings

- The session plus the request token is enough for list, create, overwrite-guard, read back and delete. No app password.
- `If-None-Match: *` works as a "write only if absent" guard (412 on a second write). A republish of the same version
  must handle 412 as "already there".
- The session cookie alone is refused: the request token (or `X-Requested-With`; both were sent in the positive runs,
  only their joint absence was tested) is required. The client module must always send both.
- **Share permission caveat:** the request said `permissions=1`, the response says `permissions=17` (read 1 + share
  16). The link is read-only (no update, create or delete bit), but the share bit is set. The design says "permission
  1"; the settings page should say "read only" and the share check should test that bits 2, 4 and 8 are absent, not
  that the value equals 1. Not yet checked: whether an anonymous visitor of the link can re-share (a link share has no
  re-share target), or whether the admin's sharing policy changes the value.
- A `Readme.md` written by WebDAV shows as the rich workspace above the file list with no extra step (screenshot:
  [readme-rich-workspace.png](readme-rich-workspace.png)). It needs the Text app, on by default in the image.
- Nextcloud 35 shows a first-run "Hub 26 Summer" modal to a new user; it is unrelated to the publisher.

## Not covered

- Calls from an installed extension (background worker, host permissions) instead of the page; the same headers apply,
  but `Origin` and cookie `SameSite` handling should be re-checked once the skeleton exists.
- The real server's version and its policies (rich workspace, sharing, trash bin). A `manual-action` issue asks the
  maintainer to run the same script there.

## Reproduce

Run the one-command Docker spike runner (starts a throwaway `nextcloud:latest` container on `127.0.0.1:18080`, waits for
readiness, disables `firstrunwizard`, runs `spike/nextcloud-session.mjs`, and tears the container down on exit):

```bash
just spike-nextcloud-docker
```

Override defaults with `NEXTCLOUD_SPIKE_PORT`, `NEXTCLOUD_SPIKE_SHOT` (default `tmp/nextcloud-spike.png`),
`PLAYWRIGHT_DIR`, or `CHROMIUM_BIN`, or pass `--dry-run` to print the planned commands without starting Docker.

Manual equivalent:

```bash
docker run -d --name publisher-spike-nc -p 127.0.0.1:18080:80 -e SQLITE_DATABASE=nc \
  -e NEXTCLOUD_ADMIN_USER=admin -e NEXTCLOUD_ADMIN_PASSWORD=<choose one> nextcloud:latest
docker exec -u www-data publisher-spike-nc php occ app:disable firstrunwizard
node spike/nextcloud-session.mjs <playwright-core dir> <chromium binary> http://127.0.0.1:18080 admin <password> shot.png
```

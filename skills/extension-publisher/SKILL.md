---
name: extension-publisher
description: Work on or configure Shelfkeeper (repository extension-publisher), a browser extension that copies signed releases of self-hosted tools from GitHub into Nextcloud folders with install guides. Use when changing its cleanup rule, its Nextcloud or GitHub calls, its guide templates, or when setting up a release folder for a tool.
compatibility: planned; no release yet
---

# Shelfkeeper

The design in `docs/design/publisher.md` is the reference until code exists.

## When to use

- You change how releases are found, verified, written or cleaned up.
- You add a tool entry or a guide language.

## Rules

1. The publisher verifies signatures and never holds or asks for a private key.
2. Cleanup deletes only names matching `<package>-<semver>.zip` or `.zip.sig`, keeps at most 3 versions, and never
   runs before the new pair was read back. Every change to this rule comes with tests.
3. Nextcloud access is the signed-in browser session only; never add an app password field.
4. Shares are read-only for everyone but the publisher account, and are created only when the person asks.
5. Run `just q-check` before calling a change done.

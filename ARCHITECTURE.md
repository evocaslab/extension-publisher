# Architecture

Reviewed against the code on 2026-12-15: the skeleton exists (WXT and Vue; a settings page and `lib/settings.ts`,
which saves entries and keeps tokens in a separate record); the other parts are the planned shape from
[docs/design/publisher.md](docs/design/publisher.md).

Shelfkeeper, "the publisher" below, is a browser extension used by one publisher account. It reads releases from GitHub and writes packages
and install guides into Nextcloud folders through the browser's signed-in session.

## Context

```mermaid
flowchart LR
    accTitle: Context
    accDescr: The publisher uses the extension, which reads releases from GitHub and writes into Nextcloud; users read the folders.
    pub(["Publisher account [person]"]) -->|"configures, confirms"| ext["Shelfkeeper [browser extension]"]
    ext -->|"reads releases [HTTPS, token]"| gh["GitHub [external]"]
    ext -->|"writes packages and guides [WebDAV, session]"| nc["Nextcloud [external]"]
    users(["Tool users [person]"]) -->|"download, read guides"| nc
    classDef person fill:#F2E6ED,stroke:#A8558A,stroke-width:2px,color:#1B1F24
    classDef service fill:#D9EAF3,stroke:#0072B2,stroke-width:2px,color:#1B1F24
    classDef external fill:#E9E9E9,stroke:#6E6E6E,stroke-width:2px,color:#1B1F24,stroke-dasharray:5 3
    class pub,users person
    class ext service
    class gh,nc external
```

## Planned parts

- Settings page (built): one entry per tool (repository, package name, public key, folder, keep N up to 3, token,
  languages). Entries and the switch are in `storage.local`; tokens are in `storage.local`, or in `storage.session`
  when "keep tokens only for this browser session" is on.
- Background worker: schedule and **Check now**, GitHub watch, signature check, write, read-back, cleanup.
- Nextcloud client: WebDAV and OCS calls with the session cookies and request token.
- Cleanup rule: a pure function from a folder listing to the names to delete.
- Guide templates: `Readme.md` and `INSTALL-<lang>.md` with placeholders.

## Invariants

- The publisher never holds a private signing key.
- Cleanup never deletes a name outside `<package>-<semver>.zip(.sig)`, and never before the read-back passed.

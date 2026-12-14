# User stories: Shelfkeeper

Checked on 2026-12-14. One entry per goal, with the Given/When/Then line that will confirm it. Status `planned`:
no code yet; each entry names its test when it is built.

## Index

| Id | Goal | Actor | Status |
| --- | --- | --- | --- |
| US-1 | publish every release without copying files | publisher | planned |
| US-2 | confirm the first publish and every delete | publisher | planned |
| US-3 | publish right after tagging | publisher | planned |
| US-4 | see what users get | publisher | planned |
| US-5 | keep tokens only for the browser session | publisher | planned |
| US-6 | install without an engineer | extension user | planned |
| US-7 | pick the right version | extension user | planned |
| US-8 | break nothing for others | extension user | planned |
| US-9 | change nothing on the server | server administrator | planned |

## US-1: publish every release without copying files

```yaml
schema: 1
id: US-1
actor: publisher
goal: publish every release without copying files
why: so that each new release reaches its folder on its own
status: planned
accept:
  - gwt: Given an entry and a new signed release, when the publisher checks, then the zip and its signature are in the entry's folder.
```

## US-2: confirm the first publish and every delete

```yaml
schema: 1
id: US-2
actor: publisher
goal: confirm the first publish and every delete
why: so that nothing disappears by surprise
status: planned
accept:
  - gwt: Given a cleanup that would delete files, when it runs, then the names are shown and nothing is deleted before I confirm.
```

## US-3: publish right after tagging

```yaml
schema: 1
id: US-3
actor: publisher
goal: publish right after tagging
why: so that I do not wait for the schedule
status: planned
accept:
  - gwt: Given a new release, when I press Check now, then it is published within a minute.
```

## US-4: see what users get

```yaml
schema: 1
id: US-4
actor: publisher
goal: see what users get
why: so that I know which version each folder holds
status: planned
accept:
  - gwt: Given several entries, when I open the status, then each shows the last version, its time and the last error.
```

## US-5: keep tokens only for the browser session

```yaml
schema: 1
id: US-5
actor: publisher
goal: keep tokens only for the browser session
why: so that a lost laptop leaks less
status: planned
accept:
  - gwt: Given the session-only switch on, when the browser restarts, then no GitHub token is on disk.
```

## US-6: install without an engineer

```yaml
schema: 1
id: US-6
actor: extension user
goal: install without an engineer
why: so that I can install the extension alone
status: planned
accept:
  - gwt: Given a published folder, when I open the guide in my language, then every step and every value to copy is there.
```

## US-7: pick the right version

```yaml
schema: 1
id: US-7
actor: extension user
goal: pick the right version
why: so that I install the current one
status: planned
accept:
  - gwt: Given four releases, when the fourth is published, then the folder holds three versions and the guide names the newest.
```

## US-8: break nothing for others

```yaml
schema: 1
id: US-8
actor: extension user
goal: break nothing for others
why: so that a mistake on my side harms nobody
status: planned
accept:
  - gwt: Given a read-only share, when I try to delete a file, then Nextcloud refuses.
```

## US-9: change nothing on the server

```yaml
schema: 1
id: US-9
actor: server administrator
goal: change nothing on the server
why: so that no app password or opening to GitHub is needed
status: planned
accept:
  - gwt: Given app passwords off and no inbound access from GitHub, when a release is published, then it still reaches the folder.
```

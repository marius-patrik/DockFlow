# Document requirements — collaboration / co-authoring (§21)

Status: implemented. This file is the module contract code links to;
parity state and open clauses live in [document.md](document.md)
(§21 Collaboration). No profile special cases.

Form follows function.

## Model

Server-authoritative collaboration semantics live in pure functions
(`packages/client/src/lib/document/collaboration.ts`) so client and server resolve
identically; the websocket diff transport plugs into them.

- **Presence**: sessions join/heartbeat/leave, stale after 30s; mode
  viewing/editing; region body/header/footer/table/footnote/textbox;
  author colours deterministic from author id (Word flag palette).
- **Remote caret/selection flags**: name + colour + region, clamped to
  document length, local author excluded. Follow-author validates the
  target is present and not oneself.
- **Conflict resolution**: paragraph/range locks keyed `region:block`
  (60s TTL, holder-only release, expired locks free the block) give
  block authors; concurrent text ops rebase via operational transform
  (insert/insert tie-break author+seq for convergence, insert/delete
  collapse, delete/delete overlap shrink).
- **Comments**: @mentions produce notification + task-assignment
  records; resolve/reopen sync is last-writer-wins by timestamp and
  idempotent under replay.
- **Track changes per author**: revisions group by author with flag
  colours.
- **Share permissions**: link role view/comment/edit, expiry, password
  verifier, guest flag; resharing is owner-only, never via link.
- **Offline**: edits queue and merge on reconnect by transforming over
  ops that landed meanwhile; collapsed ops surface as conflicts.
- **Activity feed**: edit/comment/share/lock/checkout/resolve/join/
  leave, capped, newest-first.
- **Check-out**: exclusive edit holder; others read-only.
- **Undo**: isolated to own changes — own latest op inverted and
  transformed over later remote ops; remote work never reverted.

## Surface

Collaboration bar (View menu): presence avatar + name, remote flags,
paragraph lock, check-out/check-in, offline-queue toggle, share link
role/expiry/password/guest + link status, activity feed, EN/CS/SK.

## Honest status

- Live websocket diff transport between clients: remaining wiring;
  semantics above are the contract it carries.
- Guest/anonymous link editing: permission-modelled, not exposed
  until link serving lands.
- Chat/meeting (Teams-equivalent): not hosted; comments + @mention
  task assignment are the surface.
- Version history under collaboration: depends on §1 version history.

# Document requirements — collaboration / co-authoring (§21) <!-- req:document-collaboration-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:document-collaboration-0002 -->
parity state and open clauses live in [document.md](document.md)
(§21 Collaboration). No profile special cases.

Form follows function. <!-- req:document-collaboration-0003 -->

## Model <!-- req:document-collaboration-0004 -->

Server-authoritative collaboration semantics live in pure functions <!-- req:document-collaboration-0005 -->
(`packages/client/src/lib/document/collaboration.ts`) so client and server resolve
identically; the websocket diff transport plugs into them.

- **Presence**: sessions join/heartbeat/leave, stale after 30s; mode <!-- req:document-collaboration-0006 -->
  viewing/editing; region body/header/footer/table/footnote/textbox;
  author colours deterministic from author id (Word flag palette).
- **Remote caret/selection flags**: name + colour + region, clamped to <!-- req:document-collaboration-0007 -->
  document length, local author excluded. Follow-author validates the
  target is present and not oneself.
- **Conflict resolution**: paragraph/range locks keyed `region:block` <!-- req:document-collaboration-0008 -->
  (60s TTL, holder-only release, expired locks free the block) give
  block authors; concurrent text ops rebase via operational transform
  (insert/insert tie-break author+seq for convergence, insert/delete
  collapse, delete/delete overlap shrink).
- **Comments**: @mentions produce notification + task-assignment <!-- req:document-collaboration-0009 -->
  records; resolve/reopen sync is last-writer-wins by timestamp and
  idempotent under replay.
- **Track changes per author**: revisions group by author with flag <!-- req:document-collaboration-0010 -->
  colours.
- **Share permissions**: link role view/comment/edit, expiry, password <!-- req:document-collaboration-0011 -->
  verifier, guest flag; resharing is owner-only, never via link.
- **Offline**: edits queue and merge on reconnect by transforming over <!-- req:document-collaboration-0012 -->
  ops that landed meanwhile; collapsed ops surface as conflicts.
- **Activity feed**: edit/comment/share/lock/checkout/resolve/join/ <!-- req:document-collaboration-0013 -->
  leave, capped, newest-first.
- **Check-out**: exclusive edit holder; others read-only. <!-- req:document-collaboration-0014 -->
- **Undo**: isolated to own changes — own latest op inverted and <!-- req:document-collaboration-0015 -->
  transformed over later remote ops; remote work never reverted.

## Surface <!-- req:document-collaboration-0016 -->

Collaboration bar (View menu): presence avatar + name, remote flags, <!-- req:document-collaboration-0017 -->
paragraph lock, check-out/check-in, offline-queue toggle, share link
role/expiry/password/guest + link status, activity feed, EN/CS/SK.

## Honest status <!-- req:document-collaboration-0018 -->

- Live websocket diff transport between clients: remaining wiring; <!-- req:document-collaboration-0019 -->
  semantics above are the contract it carries.
- Guest/anonymous link editing: permission-modelled, not exposed <!-- req:document-collaboration-0020 -->
  until link serving lands.
- Chat/meeting (Teams-equivalent): not hosted; comments + @mention <!-- req:document-collaboration-0021 -->
  task assignment are the surface.
- Version history under collaboration: depends on §1 version history. <!-- req:document-collaboration-0022 -->

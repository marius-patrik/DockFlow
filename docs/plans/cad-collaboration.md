# CAD Collaboration (§1) — contract

Slice 21. No new dependencies. No profile special cases.

## Storage

Collaboration state for a design lives in a hidden `cad_designs` row named
`__collab__:<designId>` under the owner's account (same pattern as version
snapshots and recovery rows), so no schema change is needed. Hidden rows are
filtered from `cad.list` and the documents library. Share-link tokens and
link passwords are stored only as SHA-256 hashes (password salted); the
plaintext token is returned once at creation.

## Model (`src/lib/cad/collaboration.ts`, pure)

- Roles `view < comment < edit < admin`; permission matrix per role
  (view/comment/edit/share/admin/lock). Owner is implicit admin.
- Shares: invited by email, bound to a user id when the account exists,
  pending otherwise; role change and revoke.
- Links: role (view/comment), expiry, optional password, public flag.
  A public link opens read-only without an account; guest status is stated
  in-product.
- Comments pinned to a face/edge/component/design target, threaded replies,
  resolved flag, markup strokes (redline polylines) attached to a comment,
  `@mentions` extracted and surfaced as notifications for the mentioned
  account.
- Presence: heartbeat with active component + current selection; stale
  entries pruned after 30 s; each author gets a deterministic colour, so
  remote selections render with author name/colour.
- Activity feed: shares, links, comments, lock, saves, version snapshots
  and job completions recorded by the server (capped, newest first).
- Check-out lock: exclusive edit lock with expiry; saves by anyone else are
  refused while held.
- Offline queue: queued ops (comment, save) carry the base `updatedAt` they
  were made against; on sync, ops whose base is stale surface as conflicts
  instead of silently overwriting, the rest apply in order.

## Server (`src/server/cad-collaboration.ts`, auto-MCP `cad.collaboration.*`)

`state`, `sharedWithMe`, `share`, `setShareRole`, `revokeShare`,
`createLink`, `revokeLink`, `openLink`, `presence`, `commentAdd`,
`commentReply`, `commentResolve`, `commentDelete`, `notifications`,
`lockAcquire`, `lockRelease`, `offlineSync`.

Access resolution is shared with `cad.get`/`cad.save`: a shared design
opens for view+ roles, saves only for edit+ and only while no other
account holds the check-out lock. Public link opening needs no session and
returns a read-only summary (name, thumbnail, feature/component counts,
comments) — never the editable document.

## Panel

Collaboration sidebar section: share by email + role, link creation
(expiry/password/public) with copyable URL, presence list with colours and
selections, pinned comments with replies/resolve/markup capture, activity
feed, lock toggle, shared-with-me list with open, offline queue status and
sync, guest-access status note. EN/CS/SK `cadCollab.*`.

## Honest partials

- Presence is heartbeat polling (15 s), not a websocket; remote selection
  is shown as author-coloured selection readout, not a viewport overlay.
- Markup is captured as polylines over a comment sketch pad and listed with
  the comment; it is not projected onto the 3D viewport.
- Offline ops queue in the panel (localStorage) and sync on demand /
  reconnect; a queued save conflicts rather than three-way merging.
- Mention notifications are in-app (notifications list), not email/push.

Status: slice 21 landed (engine + server + panel + i18n EN/CS/SK,
unit tests 9/9, cad-smoke all ok incl. 17 `dockflow_cad_collaboration_*`
MCP tools). Parity 381 → 393 checked / 325 open.

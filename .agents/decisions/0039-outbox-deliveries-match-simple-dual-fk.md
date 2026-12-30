# ADR-0039: outbox_deliveries tenant FK = MATCH SIMPLE composite + retained event FK

- Status: Accepted 2026-12-30
- Date: 2026-12-30

## Context

`outbox_deliveries(event_id, consumer)` is the relay's per-consumer
dedupe ledger. It was the sole blocked composite tenant FK in the
row 8/9 inventory (`packages/server/src/db/tenant-uniques.ts`): its
parent `outbox_events.workspace_id` stays nullable by design —
system/token actors have no workspace, and workspace erasure
set-nulls the trail instead of deleting it (the same exemption
`audit_events` carries; database.md §2). A delivery therefore has
two legitimate shapes: tenant event → delivery in that workspace;
system event → delivery with null workspace. Any semantics must
refuse a delivery whose workspace disagrees with its event's, refuse
orphan deliveries, and keep system deliveries working.

Options considered:

- **MATCH FULL composite FK alone**
  `(workspace_id, event_id) → outbox_events(workspace_id, id)`:
  MATCH FULL requires all referencing columns null or all non-null
  and matching. `event_id` is NOT NULL, so a system delivery
  (null workspace, non-null event) is refused outright. Breaks
  system rows; rejected.
- **MATCH SIMPLE composite FK alone**: a null referencing column
  skips the check entirely. System rows pass, and a non-null
  workspace is fully checked (cross-tenant and system-event-plus-
  workspace both refused), but a tenant event with a null-workspace
  delivery also passes, and an orphan delivery with null workspace
  passes. Fail-open on exactly the rows it exists to police;
  rejected alone.
- **Split system/tenant delivery tables**: duplicates the ledger,
  the relay's dedupe insert and every consumer-effect transaction;
  workspace erasure set-nulls an event's workspace, moving it
  across the split after its deliveries were written. Rejected.
- **System workspace sentinel** (workspace-required, system rows
  point at a reserved workspace): `workspaces.owner_id` is NOT NULL
  and `kind` is `personal|shared`, so the sentinel needs a fake
  owner or schema exceptions, then exclusion from membership,
  listing, storage accounting, erasure and RLS forever — a special
  case in every workspace surface to save one nullable column, and
  it contradicts the audit/outbox system-row exemption. Rejected.
- **Generated coalesce key** (`workspace_key = coalesce(workspace_id,
  <sentinel uuid>)` on parent and child, composite FK on the key):
  pure-constraint enforcement, but the child's key is generated from
  its own row, so a parent workspace transition (erasure set-null,
  backfill stamp) cannot cascade into it — the FK would block
  erasure or strand the child key. Rejected.

## Decision

`outbox_deliveries` gains a parent-derived nullable `workspace_id`
(FK to `workspaces`, `ON DELETE SET NULL`, workspace-leading index),
backfilled from its event and stamped from the event on every write
by the existing parent-derived mechanism
(`WORKSPACE_PARENT_BACKFILL_TABLES`, migration `0039`). The stamp
forces the event's exact workspace — including forcing null for a
system event — so no writer can choose a delivery's tenant. A
propagation trigger on `outbox_events` follows workspace transitions
(null → workspace on backfill, workspace → null on erasure) into
existing deliveries, the one parent whose workspace legitimately
changes after children exist.

At the composite-FK flip, this child swaps to:

- composite FK `(workspace_id, event_id) REFERENCES
  outbox_events(workspace_id, id) MATCH SIMPLE ON DELETE CASCADE
  ON UPDATE CASCADE`, **plus**
- the existing single-column FK `event_id → outbox_events(id)`
  retained permanently.

Together with the forced stamp this is fail-closed on every path:
tenant delivery in the wrong workspace and system delivery carrying
a workspace are refused by the composite FK; orphan deliveries are
refused by the retained FK even with null workspace; a tenant event
cannot acquire a null-workspace delivery because the stamp derives
the workspace from the event (and the dedupe audit's cross-tenant
check, `is distinct from`, flags any such row before the flip);
parent workspace transitions propagate by trigger and, post-flip,
`ON UPDATE CASCADE` for non-null keys. The inventory disposition is
`composite-ready-system-nullable`: included in the cross-tenant
audit and the parent `UNIQUE(workspace_id, id)` set, excluded from
the null-free flip tables (system nulls are legitimate), and the
flip SQL retains its single-column FK instead of dropping it.

## Consequences

- Tenant-FK inventory: 0 blocked (13 composite-ready + 1
  composite-ready-system-nullable + 4 missing-fk = 18 candidates).
- The flip still rides the `workspace_id` SET NOT NULL flip and the
  host READY gates; `outbox_deliveries`/`outbox_events` never join
  the NOT NULL contract — null workspace is their system shape.
- Any future child of a system-nullable parent reuses this
  disposition and mechanism instead of re-deciding MATCH semantics.

# ADR-0027: Async ownership — revisioned save queue, account epoch, vault epoch

- Status: Accepted 2026-12-27
- Date: 2026-12-27

## Context

Saves across Document, Diagram, Settings and Layout each invented
their own debounce/timer, so writes could land out of order, a shared
timer could cancel another diagram's sync, and a delete could be
undone by a pending save. Local mirrors (settings, clipboard) were
keyed globally, so one account's copy rendered for and synced into
the next. The vault store kept its key and decrypted items across a
vault change, and async completions could repopulate plaintext after
a lock. Every settings write regenerated the seeded shell layout with
fresh instance ids, remounting the shell. Plan + contract:
`.agents/notes/requirements/async-ownership.md`.

## Decision

One pattern everywhere:

- **Revisioned save queue** (`packages/client/src/lib/save-queue/`): single-flight,
  coalescing (newest queued save wins), monotonic revisions,
  generation tombstone for delete/account-switch. Document has one
  queue per open document, Diagram one per diagram key, Settings one
  shared queue for panel + shell sync, Layout one queue in the shell.
  Dirty state clears only for the latest revision with every leg
  successful.
- **Optimistic concurrency**: `settings.save`, `layouts.save`,
  `document.state.save` and `diagrams.update` accept optional
  `baseUpdatedAt`; a stored row newer than the base refuses the write
  with `CONFLICT` (`packages/server/src/assert-write-base-current.ts`).
- **Account epoch** (`packages/client/src/lib/account-epoch.ts`): increments exactly
  when the signed-in user changes; async completions apply only while
  their captured epoch is current. Settings and clipboard mirrors are
  keyed per account (`<base>:<userId|anonymous>`); the legacy unkeyed
  copy migrates once to the first signed-in account. The shell applies
  the incoming account's settings on switch before any sync write,
  and settings sync compares a last-synced snapshot so the first
  change after sign-in syncs.
- **Vault epoch** (`packages/client/src/lib/keychain-vault.ts`): increments on lock,
  unlock and vault identity change. A different vault id (or null)
  zeroes the key and drops plaintext/records; same-id wrapped-key
  rotation keeps the session. Unlock/upsert/remove completions carry
  their captured epoch and drop when stale.
- **Shell identity**: seeded/parsed shell-layout instance ids are
  deterministic, and `applySettings` reuses the previous layout object
  when structurally unchanged, so settings writes keep the shell
  mounted.

## Consequences

- `.dev/scripts/async-ownership-smoke.ts` (30 checks) covers queue
  ordering/coalescing/tombstone/failure, deterministic shell ids,
  account epoch and vault epoch transitions; verify runs it.
- Server input changes (`baseUpdatedAt`) need an API restart to go
  live; clients omit it gracefully until then only if the old server
  ignores unknown fields — restart before relying on the precondition.
- Chat/document/diagram local mirrors keep their existing keys; the
  account-epoch guard pattern is the template when they are keyed.

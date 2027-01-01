# async ownership <!-- req:async-ownership-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Positive statements only; this file is the contract the code is built against. <!-- req:async-ownership-0002 -->

## Goal <!-- req:async-ownership-0003 -->

Every asynchronous write in Dockflow has exactly one owner, one order, <!-- req:async-ownership-0004 -->
and one account. Saves sequence through a revisioned queue, local mirrors
belong to one account, and the keychain vault key/plaintext exist only
inside one unlock epoch of one vault.

## Contract <!-- req:async-ownership-0005 -->

### 1. Revisioned save queue (`packages/client/src/lib/save-queue/`) <!-- req:async-ownership-0006 -->

One function per file, file named after the function: <!-- req:async-ownership-0007 -->

- `create-revisioned-save-queue.ts` exports `createRevisionedSaveQueue`. <!-- req:async-ownership-0008 -->
- `save-queue-types.ts` holds the types (type-only file exception). <!-- req:async-ownership-0009 -->

<!-- req:async-ownership-0010 -->

```ts
export type SaveTask = (revision: number) => Promise<void>;

export interface RevisionedSaveQueue {
  /** Queue a save; returns its monotonic revision (1, 2, 3, …). */
  enqueue(task: SaveTask): number;
  /** Run the pending save now; resolves when the queue is idle. */
  flush(): Promise<void>;
  /** Drop the pending save (in-flight save finishes). */
  cancelPending(): void;
  /**
   * Tombstone: drop pending, bump the generation so completions of
   * in-flight saves are recognisably stale, and refuse nothing — the
   * next enqueue starts a fresh generation (delete-then-recreate).
   */
  invalidate(): number;
  /** True while `revision` belongs to the current generation. */
  isCurrent(revision: number): boolean;
  readonly revision: number;       // last enqueued revision
  readonly savedRevision: number;  // last completed revision
  readonly pending: boolean;       // a save is queued or running
}
```

Semantics: <!-- req:async-ownership-0011 -->

- Single-flight: at most one task runs at a time, in enqueue order. <!-- req:async-ownership-0012 -->
- Coalescing: while a task runs, only the newest queued task is kept; <!-- req:async-ownership-0013 -->
  superseded revisions never execute. The newest snapshot always wins.
- A task failure rejects that revision's `flush()` waiters, records <!-- req:async-ownership-0014 -->
  nothing as saved, and the queue continues with the next enqueue.
- `savedRevision` only advances to a revision whose task resolved and <!-- req:async-ownership-0015 -->
  whose generation is still current at completion.
- Callers snapshot state at enqueue time (or read refs inside the task <!-- req:async-ownership-0016 -->
  for the freshest value — the task runs after all earlier saves, so
  ref reads inside the task are always at least as new as enqueue).

Consumers: <!-- req:async-ownership-0017 -->

- **Document** (`DocumentPanel`): one queue per open document. Autosave <!-- req:async-ownership-0018 -->
  and manual save enqueue; dirty clears only when the completed
  revision is the latest enqueued revision and every leg succeeded.
  Partial failure keeps the document dirty and reports `error`.
- **Diagram/Flow** (`FlowPanel`): one queue per diagram key. Editing <!-- req:async-ownership-0019 -->
  diagram A and then B saves both; deleting a diagram invalidates its
  queue (pending save dropped, in-flight completion ignored, the
  diagram stays deleted); create/rename read the latest list from refs.
- **Settings** (`SettingsPanel` + shell account sync in `App`): one <!-- req:async-ownership-0020 -->
  shared queue (`packages/client/src/lib/settings-save-queue.ts`) sequences every
  server settings write, so writes land in the order they were made.
- **Layout** (`App` layout sync): one queue sequences account layout <!-- req:async-ownership-0021 -->
  writes; the debounce only decides when to enqueue.

Server side, the same rule: `settings.save`, `layouts.save`, <!-- req:async-ownership-0022 -->
`document.state.save` and `diagrams.update` accept an optional
`baseUpdatedAt` precondition. When present and the stored row is newer,
the write is refused so a stale writer reconciles instead of
clobbering: `settings.save`/`settings.workspaceSave` and
`layouts.save` return the stored record as `conflict` data (an
expected sync outcome, never a browser-console 409; an identical
re-save is a clean no-op even on a stale base), while
`document.state.save` and `diagrams.update` refuse with `CONFLICT`
and the current `updatedAt`. Omitting it keeps the previous
last-write-wins behaviour for older clients (backup restore relies
on exactly that).

### 2. Account guards on mirrors <!-- req:async-ownership-0023 -->

`packages/client/src/lib/account-epoch.ts` is the single source of account identity for <!-- req:async-ownership-0024 -->
async work:

<!-- req:async-ownership-0025 -->

```ts
export function setCurrentAccount(userId: string | null): number; // epoch
export function currentAccountEpoch(): number;
export function currentAccountId(): string | null;
export function isCurrentAccount(epoch: number): boolean;
```

- The epoch increments exactly when the signed-in user id changes <!-- req:async-ownership-0026 -->
  (sign-in, sign-out, account switch). Async completions capture the
  epoch at start and apply their result only while it is current.
- Local mirrors are keyed by account: <!-- req:async-ownership-0027 -->
  `dockflow-settings:<userId|anonymous>`,
  `dockflow-clipboard-history:<userId|anonymous>`. Switching account
  swaps the in-memory mirror to that account's copy; the previous
  account's data stays in its own key and is invisible to the next.
- Legacy unkeyed mirrors migrate once: the first signed-in account <!-- req:async-ownership-0028 -->
  claims the legacy copy (it was written by that operator), the legacy
  key is removed, and later accounts start from their own key/server.
- Settings: on account change the shell loads that account's local <!-- req:async-ownership-0029 -->
  settings (or defaults) and applies them before any sync write, so a
  sync write only ever carries the current account's values. The
  first-change-after-sign-in sync compares against the last-synced
  snapshot instead of skipping a callback: every real change syncs.
- Clipboard: server merge and sync completions check the epoch; items <!-- req:async-ownership-0030 -->
  recorded under one account sync only to that account.

### 3. Vault lock epoch (`plugins/keychain/functions/keychain-vault.ts`) <!-- req:async-ownership-0031 -->

- The vault store carries `epoch`, incremented on every lock, unlock, <!-- req:async-ownership-0032 -->
  and vault identity change.
- `setVault` with a different vault id (or `null`) zeroes the vault <!-- req:async-ownership-0033 -->
  key, drops decrypted items, and lands locked/no-vault. `setVault`
  with the same id (wrapped-key rotation, recovery rotation) keeps the
  unlocked session.
- `unlock(epoch, key, items)` applies only while `epoch` is current, <!-- req:async-ownership-0034 -->
  so a slow unlock finishing after a lock/account switch is dropped
  and its key material zeroed by the caller path.
- `upsertItem(epoch, item)` / `removeItem(epoch, id)` apply only while <!-- req:async-ownership-0035 -->
  unlocked in that epoch; async item writes capture the epoch before
  awaiting the server and their completion is a no-op after a lock.
- `lock()` zeroes key bytes, drops plaintext, bumps the epoch. <!-- req:async-ownership-0036 -->

### 4. Shell identity stability (`packages/client/src/lib/shell-layout.ts`) <!-- req:async-ownership-0037 -->

- `defaultShellLayout(seed)` is deterministic: instance ids derive from <!-- req:async-ownership-0038 -->
  element id + region (`<elementId>@<region>`, multi elements get an
  index suffix), so regenerating the seeded default yields identical
  React keys and the shell keeps its mounted state across settings
  writes.
- `parseShellLayout` keeps stored instance ids; a missing id derives <!-- req:async-ownership-0039 -->
  deterministically the same way.
- `createShellInstance` (user adding an element in edit mode) keeps <!-- req:async-ownership-0040 -->
  unique ids; identity only needs stability for regeneration paths.
- `applySettings` reuses the previous shell-layout object when the <!-- req:async-ownership-0041 -->
  parsed/seeded config is structurally identical, so subscribers see
  no change and nothing remounts.

## Verification <!-- req:async-ownership-0042 -->

- `.dev/scripts/async-ownership-smoke.ts`: queue ordering/coalescing/ <!-- req:async-ownership-0043 -->
  tombstone/failure, deterministic shell ids, vault epoch transitions,
  account epoch transitions. Pure logic, runs under `bun run verify`.
- Typecheck, Biome, build on the touched files; full verify reported <!-- req:async-ownership-0044 -->
  honestly with parallel-churn failures separated.

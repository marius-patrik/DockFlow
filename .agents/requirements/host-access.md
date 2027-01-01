# Host access flag — contract <!-- req:host-access-0001 -->

Preserved contract detail (former plan: host-access.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:host-access-0002 -->

Registration is open. Every account starts with `user.host_access = false`. <!-- req:host-access-0003 -->
Host access is the permission to touch the machine Dockflow runs on.

## Schema <!-- req:host-access-0004 -->

- `user.hostAccess: boolean` (column `host_access`, default `false`, <!-- req:host-access-0005 -->
  not null), exposed on the Better Auth session user as a read-only
  additional field (`input: false` — clients cannot set it at sign-up
  or profile update).
- The flag is read fresh from Postgres on every gated call <!-- req:host-access-0006 -->
  (`packages/server/src/host-access.ts`), so revoking it takes effect
  immediately, without waiting for session refresh.

## Gated surfaces (`hostProcedure` / explicit check) <!-- req:host-access-0007 -->

- Terminal + file-watch WebSockets (`/api/terminal`, `/api/watch`) <!-- req:host-access-0008 -->
- `files.*` (list/read/write/create/rename/delete/copy/upload/search) <!-- req:host-access-0009 -->
- `git.*` (all — status/diff expose the working tree, mutations write it) <!-- req:host-access-0010 -->
- `repos.setActive/local/clone` <!-- req:host-access-0011 -->
- `document.readFile/writeFile/upload`, `pdf.readFile/upload` <!-- req:host-access-0012 -->
- `context.capture` (reads files/diffs server-side) <!-- req:host-access-0013 -->
- Database writes: connection create/update/delete/test, row <!-- req:host-access-0014 -->
  insert/update/delete, DDL, and raw SQL with `readOnly: false`.
  Read-only browsing/SQL stays available to every signed-in account,
  with app-internal tables hidden by the existing guard.
- `acp.start/prompt/permission` (agents run processes on the host) <!-- req:host-access-0015 -->
- MCP `gated` tools (destructive/secret class) in `callDockflowTool`; <!-- req:host-access-0016 -->
  host-gated tRPC procedures also refuse through the MCP caller.

## Administration <!-- req:host-access-0017 -->

- The machine owner (Assistant-bridge rule: `ASSISTANT_BRIDGE_EMAIL`, else <!-- req:host-access-0018 -->
  first registered user) manages the flag in Settings → Host access
  (`admin.users`, `admin.setHostAccess`, owner-only server-side).
- The owner account itself is granted in the database; the toggle <!-- req:host-access-0019 -->
  covers every account including the owner's own.

## Preserved contract detail — remainder <!-- req:host-access-0020 -->

Contract detail from the former plan that the rows above do not carry <!-- req:host-access-0021 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

- The machine owner (`DOCKFLOW_OWNER_EMAIL`, else <!-- req:host-access-0022 -->

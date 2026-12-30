# Host access flag — contract

Registration is open. Every account starts with `user.host_access = false`.
Host access is the permission to touch the machine Dockflow runs on.

## Schema

- `user.hostAccess: boolean` (column `host_access`, default `false`,
  not null), exposed on the Better Auth session user as a read-only
  additional field (`input: false` — clients cannot set it at sign-up
  or profile update).
- The flag is read fresh from Postgres on every gated call
  (`packages/server/src/host-access.ts`), so revoking it takes effect
  immediately, without waiting for session refresh.

## Gated surfaces (`hostProcedure` / explicit check)

- Terminal + file-watch WebSockets (`/api/terminal`, `/api/watch`)
- `files.*` (list/read/write/create/rename/delete/copy/upload/search)
- `git.*` (all — status/diff expose the working tree, mutations write it)
- `repos.setActive/local/clone`
- `document.readFile/writeFile/upload`, `pdf.readFile/upload`
- `context.capture` (reads files/diffs server-side)
- Database writes: connection create/update/delete/test, row
  insert/update/delete, DDL, and raw SQL with `readOnly: false`.
  Read-only browsing/SQL stays available to every signed-in account,
  with app-internal tables hidden by the existing guard.
- `acp.start/prompt/permission` (agents run processes on the host)
- MCP `gated` tools (destructive/secret class) in `callDockflowTool`;
  host-gated tRPC procedures also refuse through the MCP caller.

## Administration

- The machine owner (Assistant-bridge rule: `ASSISTANT_BRIDGE_EMAIL`, else
  first registered user) manages the flag in Settings → Host access
  (`admin.users`, `admin.setHostAccess`, owner-only server-side).
- The owner account itself is granted in the database; the toggle
  covers every account including the owner's own.

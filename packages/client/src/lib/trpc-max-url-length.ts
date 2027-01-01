/**
 * Canonical cap for tRPC `httpBatchLink` batch URLs, shared by every
 * client (shell App + plugin startup) so the two can never drift.
 *
 * Without a cap, a second context restoring a layout with many panels
 * batches dozens of GET queries (repos.active, git.status, files.list,
 * many files.read, …) into one URL; the request line alone exceeds the
 * server's header limit and the whole batch fails 431 (Request Header
 * Fields Too Large), taking every panel's data down with it. The
 * server (Bun.serve in packages/server/src/index.ts) configures no
 * header limit of its own, so the runtime/proxy default applies —
 * commonly 8–16 KiB for the full header block, cookies included.
 * 2000 keeps the URL safely below that with room for auth cookies and
 * the remaining headers, while still batching a useful number of
 * queries per request; tRPC splits larger batches into several
 * requests instead of failing them all.
 */
export const TRPC_MAX_URL_LENGTH = 2000;

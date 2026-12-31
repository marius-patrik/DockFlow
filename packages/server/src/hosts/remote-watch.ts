/**
 * Remote watch (SSH slice 3): polling snapshot diff — no agent/install
 * on the remote. Snapshot = path+mtime+size for files under the
 * effective root (ignored dirs pruned, capped); diff yields changed
 * root-relative paths in the same shape the local watcher broadcasts.
 */

export type WatchSnapshot = Map<string, string>;

export const CAP = 20000;

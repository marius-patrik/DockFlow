/** `dockflow-<db>-20261228T131900Z.dump` — sortable, UTC, no collisions by second. */
export function backupFileName(database: string, at: Date): string {
  const stamp = at.toISOString().replace(/[-:]/g, '').replace(/\..*$/, 'Z');
  const safeDb = database.replace(/[^A-Za-z0-9_-]/g, '_');
  return `dockflow-${safeDb}-${stamp}.dump`;
}

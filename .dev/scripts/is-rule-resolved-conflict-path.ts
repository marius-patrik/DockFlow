import { isDatabaseRequirementsPath } from './database-requirements-merge';
import { isAppendOnlyPath } from './is-append-only-path';
import { isTodoPath } from './is-todo-path';
import { isMigrationCollisionPath } from './migration-renumber';

/**
 * Paths whose conflicts the landing rules resolve mechanically
 * (PLAN table merge, append-only union, database checklist
 * semantic merge, migration renumber). The land-queue forecast
 * passes a tip conflicting only here, and a tip held only here
 * requeues when dev advances (land-queue-state.ts) instead of
 * waiting for a new commit on its own branch.
 */
export function isRuleResolvedConflictPath(file: string): boolean {
  return (
    isTodoPath(file) ||
    isAppendOnlyPath(file) ||
    isDatabaseRequirementsPath(file) ||
    isMigrationCollisionPath(file)
  );
}

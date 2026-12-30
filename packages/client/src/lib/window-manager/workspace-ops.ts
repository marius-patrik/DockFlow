/**
 * Workspace management operations (slice 4): rename, reorder,
 * adjacent switching and delete guards as pure functions over the
 * slot list. Runtime wiring lives in packages/client/src/lib/layout.ts; the overview
 * and commands are thin callers. IDs never change — renaming or
 * reordering a workspace keeps window rules and pending panels valid.
 */

export const WORKSPACE_NAME_MAX = 40;

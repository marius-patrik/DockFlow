/**
 * Workspaces, minimize/restore, scratchpad, window rules, layout presets, display zones. Split from layout.ts.
 */
/** Running minimize/restore animations, by panel id (cancel on reverse). */
export const windowMinimizeAnimations = new Map<string, Animation>();

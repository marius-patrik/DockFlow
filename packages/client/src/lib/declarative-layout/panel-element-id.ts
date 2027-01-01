/**
 * Panels as layout elements (edit-mode slice): every panel is
 * placeable in the declarative tree as `panel:<panelId>`, so a
 * profile or user layout can declare e.g. a fixed terminal strip
 * or an Agent column outside the window area. The prefix is the
 * whole mechanism — no per-panel special cases.
 * Contract: .agents/requirements/declarative-layout.md
 */
export function panelElementId(panelId: string): string {
  return `panel:${panelId}`;
}

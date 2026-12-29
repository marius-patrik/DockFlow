export interface WindowTitleParts {
  /** Active panel title (file name for editor/document tabs). */
  panelTitle: string | null;
  /** Active workspace/repo label. */
  workspaceLabel: string | null;
  /** Number of editor files with unsaved changes. */
  dirtyCount: number;
}

/**
 * `[● ]<panel> — <workspace> — Dockflow`; empty and duplicate segments
 * drop out so the title never stutters ("Dockflow — Dockflow").
 */
export function buildWindowTitle({
  panelTitle,
  workspaceLabel,
  dirtyCount,
}: WindowTitleParts): string {
  const segments: string[] = [];
  for (const segment of [panelTitle, workspaceLabel, 'Dockflow']) {
    const trimmed = segment?.trim();
    if (trimmed && !segments.includes(trimmed)) segments.push(trimmed);
  }
  const title = segments.join(' — ');
  return dirtyCount > 0 ? `● ${title}` : title;
}

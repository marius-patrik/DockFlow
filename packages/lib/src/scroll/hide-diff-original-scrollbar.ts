/**
 * One vertical scrollbar per diff: the original and modified panes
 * scroll in sync, so the modified pane's scrollbar owns the diff and
 * the original pane's duplicate vertical scrollbar is hidden (its
 * horizontal scrollbar stays, per-pane). Monaco applies the shared
 * editor options to both sub-editors, so this runs on mount for every
 * DiffEditor surface (Source Control, Editor conflict compare);
 * scrollbars.css carries the matching display guard so a later
 * options re-apply cannot resurrect the second bar.
 */
export function hideDiffOriginalScrollbar(diffEditor: {
  getOriginalEditor(): {
    updateOptions(options: { scrollbar: { vertical: 'hidden' } }): void;
  };
}): void {
  diffEditor.getOriginalEditor().updateOptions({ scrollbar: { vertical: 'hidden' } });
}

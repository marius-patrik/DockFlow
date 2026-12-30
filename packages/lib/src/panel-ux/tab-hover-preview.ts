/**
 * Tab hover preview text: the label (only when the strip does not
 * already show it in full — icon-only tabs and clipped labels), the
 * path when distinct, and every tab state the strip shows as an
 * icon/dot — unsaved, pinned, read-only, preview — so hover explains
 * the glyphs instead of repeating the visible label verbatim. Empty
 * when the tab already says everything; the caller renders no
 * tooltip then. State labels arrive localised.
 */
export function tabHoverPreview(input: {
  label: string;
  /** True when the full label is visible on the strip. */
  labelVisible?: boolean;
  path: string | null;
  dirty: boolean;
  unsavedLabel: string;
  pinned?: boolean;
  pinnedLabel?: string;
  readonly?: boolean;
  readonlyLabel?: string;
  preview?: boolean;
  previewLabel?: string;
}): string {
  const lines: string[] = [];
  if (!input.labelVisible) lines.push(input.label);
  if (input.path && input.path !== input.label) lines.push(input.path);
  const states = [
    input.dirty ? input.unsavedLabel : null,
    input.pinned ? input.pinnedLabel : null,
    input.readonly ? input.readonlyLabel : null,
    input.preview ? input.previewLabel : null,
  ].filter((state): state is string => Boolean(state));
  if (states.length > 0) lines.push(states.join(' · '));
  return lines.join('\n');
}

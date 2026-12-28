/**
 * Tab hover preview text: title, path (when distinct) and every tab
 * state the strip shows as an icon/dot — unsaved, pinned, read-only,
 * preview — so hover (and icon-only tabs) explain the glyphs instead
 * of leaving them to guesswork. State labels arrive localised.
 */
export function tabHoverPreview(input: {
  label: string;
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
  const lines = [input.label];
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

/** Tab hover preview text: title, path (when distinct) and dirty state. */
export function tabHoverPreview(input: {
  label: string;
  path: string | null;
  dirty: boolean;
  unsavedLabel: string;
}): string {
  const lines = [input.label];
  if (input.path && input.path !== input.label) lines.push(input.path);
  if (input.dirty) lines.push(input.unsavedLabel);
  return lines.join('\n');
}

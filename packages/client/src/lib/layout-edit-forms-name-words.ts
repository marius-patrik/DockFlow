/**
 * Words in a settings key / theme variable name, split on separators
 * and camelCase humps: `workbench.editor.showTabs` is
 * [workbench, editor, show, tabs] and `--tab-max-width` is
 * [tab, max, width]. Word matching keeps `table`/`tablet` out of the
 * tab-bar inspector while camelCase tab fields stay in.
 */
export function nameWords(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

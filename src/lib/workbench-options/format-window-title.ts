/**
 * Expand a `window.title` template. Supported variables mirror VS
 * Code's: `${activeEditorShort}` (file name), `${activeEditorMedium}`
 * (folder/file), `${activeEditorLong}` (full path), `${rootName}`
 * (workspace name) and `${appName}`. Unknown variables are dropped;
 * an empty template (or one that expands to nothing) falls back to
 * the stock title.
 */
export function formatWindowTitle(
  template: string,
  context: { activeFilePath?: string | null | undefined; rootName?: string },
): string {
  const path = context.activeFilePath ?? '';
  const name = path.split('/').pop() ?? '';
  const parts = path.split('/').filter(Boolean);
  const medium = parts.length > 1 ? `${parts[parts.length - 2]}/${name}` : name;
  const variables: Record<string, string> = {
    activeEditorShort: name,
    activeEditorMedium: medium,
    activeEditorLong: path,
    rootName: context.rootName ?? 'Dockflow',
    appName: 'Dockflow',
  };
  const expanded = template
    .replace(/\$\{(\w+)\}/g, (_match, key: string) => variables[key] ?? '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|·]+|[\s\-–—|·]+$/g, '')
    .trim();
  return expanded || 'Dockflow';
}

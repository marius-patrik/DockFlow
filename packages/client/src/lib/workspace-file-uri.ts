/** file:// URI for a workspace-relative path (model identity). */
export function workspaceFileUri(workspaceRoot: string, relPath: string): string {
  const encoded = relPath.split('/').map(encodeURIComponent).join('/');
  return `file://${workspaceRoot}/${encoded}`;
}

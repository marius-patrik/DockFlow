export interface EditorBreadcrumbSegment {
  /** Display name of this path segment. */
  name: string;
  /** Workspace-relative path up to and including this segment. */
  path: string;
  /** True for the final segment — the open file itself. */
  isFile: boolean;
}

/**
 * Split a workspace-relative editor path into breadcrumb segments,
 * each carrying the path Explorer should reveal when it is clicked:
 * a folder segment reveals that folder, the file segment reveals
 * the file. Empty and root paths yield no segments.
 */
export function editorBreadcrumbSegments(path: string): EditorBreadcrumbSegment[] {
  const names = path.split('/').filter(Boolean);
  return names.map((name, index) => ({
    name,
    path: names.slice(0, index + 1).join('/'),
    isFile: index === names.length - 1,
  }));
}

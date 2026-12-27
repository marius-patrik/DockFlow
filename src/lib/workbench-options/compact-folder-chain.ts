/**
 * `explorer.compactFolders`: a folder whose only entry is another folder
 * renders as one combined `a/b/c` row. This returns that single child
 * directory (the tree walks the chain), or null when the folder has any
 * other content.
 */
export interface CompactFolderEntry {
  name: string;
  path: string;
  type: 'file' | 'directory';
}

export function compactFolderChild<T extends CompactFolderEntry>(
  entries: readonly T[],
): T | null {
  if (entries.length !== 1) return null;
  const only = entries[0];
  return only && only.type === 'directory' ? only : null;
}

export interface DropVerdict {
  ok: boolean;
  reason?: string;
}

/** Drag-drop validity for moving `from` into directory `targetDir` ('' = root). */
export function canDropFileEntry(from: string, targetDir: string): DropVerdict {
  if (!from) return { ok: false, reason: 'Nothing is being dragged.' };
  if (targetDir === from) return { ok: false, reason: 'Cannot move a folder into itself.' };
  if (targetDir.startsWith(`${from}/`))
    return { ok: false, reason: 'Cannot move a folder into its own subfolder.' };
  const parent = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '';
  if (parent === targetDir) return { ok: false, reason: 'Already in this folder.' };
  return { ok: true };
}

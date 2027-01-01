import { uniqueName } from '@dockflow/lib/smart-defaults/unique-name';

export interface SiblingEntry {
  name: string;
  type: 'file' | 'directory';
}

/** Extension including the dot, or '' — dotfiles have no extension. */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return name.slice(dot).toLowerCase();
}

/**
 * Suggested name for a new file in a folder (.agents/requirements/ux-phase33.md):
 * `untitled` plus the extension most sibling files use, so a new file
 * in a TypeScript folder starts as `untitled.ts`. Dotfiles and
 * extensionless files do not vote; ties break alphabetically so the
 * suggestion is deterministic. With no voting siblings the active
 * file's extension wins, then no extension. Uniquified against every
 * sibling name, folders included.
 */
export function suggestFileName(context: {
  siblings?: SiblingEntry[] | undefined;
  activeFileName?: string | undefined;
}): string {
  const siblings = Array.isArray(context?.siblings) ? context.siblings : [];
  const votes = new Map<string, number>();
  for (const sibling of siblings) {
    if (sibling?.type !== 'file' || typeof sibling.name !== 'string') continue;
    const extension = extensionOf(sibling.name);
    if (extension) votes.set(extension, (votes.get(extension) ?? 0) + 1);
  }
  const majority = [...votes.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0]?.[0];
  const extension =
    majority ??
    (typeof context?.activeFileName === 'string' ? extensionOf(context.activeFileName) : '');
  const taken = new Set(
    (siblings.map((sibling) => sibling?.name).filter(Boolean) as string[]).map((name) =>
      name.toLowerCase(),
    ),
  );
  // Number the stem, keep the extension: untitled.ts, untitled-2.ts.
  // The full candidate is checked, so a folder named `untitled`
  // blocks the extensionless suggestion but not `untitled.ts`.
  for (let suffix = 1; ; suffix += 1) {
    const stem = suffix === 1 ? 'untitled' : `untitled-${suffix}`;
    const candidate = `${stem}${extension}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

/** Suggested name for a new folder: `new-folder`, uniquified. */
export function suggestFolderName(siblings?: SiblingEntry[] | undefined): string {
  const taken = (Array.isArray(siblings) ? siblings : [])
    .map((sibling) => sibling?.name)
    .filter(Boolean) as string[];
  return uniqueName('new-folder', taken);
}

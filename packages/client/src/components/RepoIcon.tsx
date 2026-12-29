import { cn } from 'cn';
import { FolderGit2 } from 'lucide-react';

/**
 * The canonical repository glyph: a git folder, used by the repo
 * selector trigger and its workspace rows (GitHub rows keep the
 * GitHub brand glyph). Sized by the shared icon tokens — base by
 * default, `size-(--icon-size-sm)`/`size-(--icon-size-lg)` via
 * className — so the appearance icon-size setting governs it like
 * every other shell icon. lucide-animated has no FolderGit glyph,
 * so this is the static form in every icon pack.
 */
export function RepoIcon({ className }: { className?: string }) {
  return <FolderGit2 aria-hidden="true" className={cn('size-(--icon-size) shrink-0', className)} />;
}

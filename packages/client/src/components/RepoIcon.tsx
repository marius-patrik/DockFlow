import { cn } from 'cn';
import { PANEL_ICONS } from '@/components/panel-icons';

/**
 * The general repository glyph, derived from the canonical panel-icon
 * registry (`folder-git` in panel-icons.tsx): the repo selector
 * trigger and its workspace rows render the same glyph as the
 * repository panel and the sidebar Repository view, honouring the
 * icon theme (pack, per-panel mapping, colour) and sized by the
 * shared `--icon-size` tokens — base by default,
 * `size-(--icon-size-sm)`/`size-(--icon-size-lg)` via className.
 * Specifically-GitHub rows keep the GitHub brand glyph.
 */
export function RepoIcon({ className }: { className?: string }) {
  const RepositoryPanelIcon = PANEL_ICONS.github;
  return <RepositoryPanelIcon className={cn('size-(--icon-size) shrink-0', className)} />;
}

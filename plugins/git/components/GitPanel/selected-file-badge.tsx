import { Tip } from '@dockflow/lib/components/Tip';
import { Badge } from '@dockflow/lib/components/ui/badge';
import type { SelectedDiff } from './part-01';

/**
 * Selected-file badge over the diff: filename first, the muted
 * directory truncates first (flex-1/min-w-0), full path in the tooltip.
 */
export function SelectedFileBadge({ selected }: { selected: SelectedDiff }) {
  const name = selected.path.split('/').pop() ?? selected.path;
  const dir = selected.path.slice(0, selected.path.length - name.length).replace(/\/$/, '');
  const state = selected.untracked ? 'untracked' : selected.staged ? 'staged' : 'working tree';
  return (
    <Tip content={<span className="font-mono text-caption break-all">{selected.path}</span>}>
      <Badge variant="outline" className="max-w-[min(36rem,60vw)] min-w-0 shrink bg-background/80">
        <span className="min-w-0 shrink truncate">{name}</span>
        {dir ? <span className="min-w-0 flex-1 truncate text-muted-foreground">{dir}</span> : null}
        <span className="shrink-0">· {state}</span>
      </Badge>
    </Tip>
  );
}

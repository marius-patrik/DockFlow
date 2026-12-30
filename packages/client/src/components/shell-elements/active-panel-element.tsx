import { LayoutGrid } from '@/components/AnimatedIcon';
import { panelTitle } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';
import type { ShellElementProps } from './part-01';

export function ActivePanelElement({ region }: ShellElementProps) {
  const activePanelId = useAppStore((state) => state.activePanelId);
  const panelIds = useAppStore((state) => state.panelIds);
  return (
    <span
      className={`flex items-center gap-(--tab-spacing) text-xs whitespace-nowrap ${
        region === 'sidebar' ? 'px-(--tab-spacing) py-1' : ''
      }`}
    >
      <LayoutGrid className="size-3.5 shrink-0" />
      {activePanelId ? panelTitle(activePanelId) : 'no panel'} · {panelIds.length} open
    </span>
  );
}

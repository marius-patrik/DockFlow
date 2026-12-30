import { Pin, PinOff } from 'lucide-react';
import { memo } from 'react';
import { ArrowDown, ArrowUp } from '@/components/AnimatedIcon';
import { PANEL_ICONS } from '@/components/panel-icons';
import { DockRailPreview } from '@/components/settings/DockRailPreview';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PANEL_IDS, panelTitle } from '@/lib/layout';
import { PINNED_PLACEMENTS } from '@/lib/pinned-placement';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

export const PinnedPanelsEditor = memo(function PinnedPanelsEditor() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const setPinned = (next: string[]) => updateSettingsValues({ 'general.pinnedPanels': next });
  const move = (id: string, delta: number) => {
    const index = pinnedPanels.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= pinnedPanels.length) return;
    const next = [...pinnedPanels];
    const currentItem = next[index];
    const nextItem = next[target];
    if (currentItem === undefined || nextItem === undefined) return;
    next[index] = nextItem;
    next[target] = currentItem;
    setPinned(next);
  };
  return (
    <div className="box-border w-full min-w-0 max-w-4xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h3 className="text-sm font-medium">Pinned panels</h3>
        <p className="text-sm text-muted-foreground">
          Pinned apps appear in this order on the chosen surface — sidebar, activity bar (bottom
          placement is the taskbar) or floating dock. Drag them there to reorder, or use the arrows.
          Unpinned panels still open from the command palette and menus.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-sm">Placement</Label>
        <Select
          value={pinnedPlacement ?? 'sidebar'}
          onValueChange={(value) => updateSettingsValues({ 'general.pinnedPlacement': value })}
        >
          <SelectTrigger className="h-8 w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PINNED_PLACEMENTS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DockRailPreview />
      <div className="grid gap-1">
        {PANEL_IDS.map((id) => {
          const Icon = PANEL_ICONS[id];
          const pinned = pinnedPanels.includes(id);
          const index = pinnedPanels.indexOf(id);
          return (
            <div
              key={id}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <Icon className="size-4" animateOnHover />
              <span className="min-w-0 flex-1 truncate text-sm">{panelTitle(id)}</span>
              {pinned ? (
                <>
                  <Tip content="Move up">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move up"
                      className="size-7"
                      disabled={index === 0}
                      onClick={() => move(id, -1)}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip content="Move down">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Move down"
                      className="size-7"
                      disabled={index === pinnedPanels.length - 1}
                      onClick={() => move(id, 1)}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                  </Tip>
                </>
              ) : null}
              <Button
                variant={pinned ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() =>
                  setPinned(
                    pinned ? pinnedPanels.filter((entry) => entry !== id) : [...pinnedPanels, id],
                  )
                }
              >
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? 'Unpin' : 'Pin'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
});

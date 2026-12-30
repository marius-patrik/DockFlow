import { toggleSecondaryPanel } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { EdgeAreaToggleElement } from './edge-area-toggle-element';
import type { ShellElementProps } from './part-01';

export function SecondaryPanelToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondaryPanelEnabled');
  const location = useAppStore((state) => state.secondaryLocation);
  const open = useAppStore((state) => state.secondaryOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary panel"
      location={location}
      open={open}
      commandId="view.toggle-secondary-panel"
      onToggle={toggleSecondaryPanel}
    />
  );
}

import { toggleSecondarySidebar } from '@/lib/layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';
import { EdgeAreaToggleElement } from './edge-area-toggle-element';
import type { ShellElementProps } from './part-01';

export function SecondarySidebarToggleElement({ region }: ShellElementProps) {
  const enabled = useSetting<boolean>('general.secondarySidebarEnabled');
  const side = useAppStore((state) => state.secondarySidebarSide);
  const open = useAppStore((state) => state.secondarySidebarOpen);
  if (enabled === false) return null;
  return (
    <EdgeAreaToggleElement
      region={region}
      name="secondary sidebar"
      location={side}
      open={open}
      commandId="view.toggle-secondary-sidebar"
      onToggle={toggleSecondarySidebar}
    />
  );
}

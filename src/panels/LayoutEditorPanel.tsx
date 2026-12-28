/**
 * Layout editor tab: the shell layout editor as a real Dockview panel.
 * Entering layout edit mode opens it as a floating window by default
 * (ShellLayoutProvider); it can then be docked, split or pinned like
 * any other tab. Content is ShellEditPanel, rendered inside the
 * provider's DndContext so palette drags reach the shell regions.
 */
import { ShellEditPanel } from '@/components/ShellEditPanel';

export function LayoutEditorPanel() {
  return <ShellEditPanel />;
}

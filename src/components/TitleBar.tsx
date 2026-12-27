import { ShellRegion } from '@/components/ShellLayout';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * Titlebar chrome: renders the titlebar region of the shell layout config
 * (elements are registered in lib/shell-layout.ts, editable in layout edit
 * mode). The menubar, location switcher, omnibar etc. are elements now.
 * A region listed in the config's hiddenRegions renders no bar at all
 * (general customisation; edit mode still shows it for editing).
 */
export function TitleBar() {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'titlebar'));
  const editMode = useAppStore((state) => state.shellEditMode);
  if (hidden && !editMode) return null;
  return (
    <header className="relative z-20 flex h-(--titlebar-height-px) shrink-0 items-center bg-(--titlebar-background) px-(--shell-spacing) text-(--titlebar-foreground) border-b border-(--titlebar-border) select-none">
      <ShellRegion region="titlebar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </header>
  );
}

import { ShellRegion } from '@/components/ShellLayout';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * Status bar chrome: renders the statusbar region of the shell layout.
 * Spacing single-source: this footer owns inline padding
 * (--shell-spacing), the region flex gap owns sibling separation, bar
 * height/element centring are derived in index.css — no element margins.
 * A region listed in the config's hiddenRegions renders no bar at all
 * (general customisation, e.g. the macOS profile; edit mode still
 * shows it for editing). `workbench.statusBarVisible` off hides it
 * the same way (VS Code slice 9 long tail 5).
 */
export function AppFooter() {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'statusbar'));
  const editMode = useAppStore((state) => state.shellEditMode);
  const statusBarVisible = useSetting<boolean>('workbench.statusBarVisible') !== false;
  if ((hidden || !statusBarVisible) && !editMode) return null;
  return (
    <footer
      data-shell-region-chrome="statusbar"
      className="flex h-(--statusbar-height-px) shrink-0 items-center bg-(--statusbar-background) px-(--shell-spacing) text-(length:--statusbar-font-size,0.75rem) text-(--statusbar-foreground) border-t border-(--statusbar-border)"
    >
      <ShellRegion region="statusbar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </footer>
  );
}

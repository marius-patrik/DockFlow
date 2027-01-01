import { PlacementShellBars, ShellBar } from '@/components/shell-bar';
import { useChromePlan } from '@/hooks/use-breakpoint';
import { isShellRegionHidden, resolveShellBars } from '@/lib/shell-layout';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * Status bar chrome: renders the statusbar region of the shell layout.
 * Spacing single-source: this footer owns inline padding
 * (--shell-spacing), the region flex gap owns sibling separation, bar
 * height/element centring are derived in index.css — no element margins.
 * A region listed in the config's hiddenRegions renders no bar at all
 * (general customisation, e.g. the macOS profile; edit mode still
 * shows it for editing). `appearance.statusbarVisible` off hides it
 * the same way.
 */
export function AppFooter({
  includeSiblingBottomBars = false,
}: {
  /** Legacy arrangement only: the declarative tree mounts every
   * bottom bar at its own container. */
  includeSiblingBottomBars?: boolean;
} = {}) {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'statusbar'));
  const editMode = useAppStore((state) => state.shellEditMode);
  const statusBarVisible = useSetting<boolean>('appearance.statusbarVisible') !== false;
  const plan = useChromePlan();
  const shellLayout = useAppStore((state) => state.shellLayout);
  const statusBar = resolveShellBars(shellLayout).find((bar) => bar.id === 'statusbar');
  return (
    <>
      {(hidden || !statusBarVisible) && !editMode ? null : statusBar ? (
        <ShellBar
          bar={statusBar}
          chromeAttrs={{
            'data-breakpoint': plan.breakpoint,
            'data-statusbar-shed-level': String(plan.statusbarShedLevel),
          }}
          className="h-(--statusbar-height-px) bg-(--statusbar-background) text-(length:--statusbar-font-size,0.75rem) text-(--statusbar-foreground) border-t border-(--statusbar-border)"
        />
      ) : null}
      {includeSiblingBottomBars ? (
        <PlacementShellBars placement="bottom" exclude={['statusbar']} />
      ) : null}
    </>
  );
}

import { ShellRegion } from '@/components/ShellLayout';

/**
 * Status bar chrome: renders the statusbar region of the shell layout.
 * Spacing single-source: this footer owns inline padding
 * (--shell-spacing), the region flex gap owns sibling separation, bar
 * height/element centring are derived in index.css — no element margins.
 */
export function AppFooter() {
  return (
    <footer className="flex h-(--statusbar-height-px) shrink-0 items-center bg-(--shell-background) px-(--shell-spacing) text-xs text-(--shell-foreground)">
      <ShellRegion region="statusbar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </footer>
  );
}

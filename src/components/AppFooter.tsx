import { ShellRegion } from '@/components/ShellLayout';

/**
 * Status bar chrome: renders the statusbar region of the shell layout.
 * Spacing single-source: this footer owns inline padding
 * (--shell-spacing), the region flex gap owns sibling separation, bar
 * height/element centring are derived in index.css — no element margins.
 */
export function AppFooter() {
  return (
    <footer className="flex h-(--statusbar-height-px) shrink-0 items-center bg-(--statusbar-background) px-(--shell-spacing) text-(length:--statusbar-font-size,0.75rem) text-(--statusbar-foreground) border-t border-(--statusbar-border)">
      <ShellRegion region="statusbar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </footer>
  );
}

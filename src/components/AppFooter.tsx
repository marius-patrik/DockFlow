import { ShellRegion } from '@/components/ShellLayout';

/** Status bar chrome: renders the statusbar region of the shell layout. */
export function AppFooter() {
  return (
    <footer className="flex h-(--statusbar-height) shrink-0 bg-(--shell-background) px-3 text-xs text-(--shell-foreground)">
      <ShellRegion region="statusbar" className="flex-1 gap-3" />
    </footer>
  );
}

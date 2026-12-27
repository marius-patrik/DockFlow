import { ShellRegion } from '@/components/ShellLayout';

/**
 * Titlebar chrome: renders the titlebar region of the shell layout config
 * (elements are registered in lib/shell-layout.ts, editable in layout edit
 * mode). The menubar, location switcher, omnibar etc. are elements now.
 */
export function TitleBar() {
  return (
    <header className="relative z-20 flex h-(--titlebar-height) shrink-0 bg-(--shell-background) px-2 text-(--shell-foreground) select-none">
      <ShellRegion region="titlebar" className="flex-1 gap-2" />
    </header>
  );
}

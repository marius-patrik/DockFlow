import { ShellRegion } from '@/components/ShellLayout';

/**
 * Titlebar chrome: renders the titlebar region of the shell layout config
 * (elements are registered in lib/shell-layout.ts, editable in layout edit
 * mode). The menubar, location switcher, omnibar etc. are elements now.
 */
export function TitleBar() {
  return (
    <header className="relative z-20 flex h-(--titlebar-height-px) shrink-0 items-center bg-(--titlebar-background) px-(--shell-spacing) text-(--titlebar-foreground) border-b border-(--titlebar-border) select-none">
      <ShellRegion region="titlebar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </header>
  );
}

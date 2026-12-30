import { resolveCustomTitleBarVisibility } from '@dockflow/plugin-preferences/functions/resolve-custom-title-bar-visibility';
import { resolveTitleBarStyle } from '@dockflow/plugin-preferences/functions/resolve-title-bar-style';
import { useEffect, useState } from 'react';
import { ShellRegion } from '@/components/ShellLayout';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

/**
 * Titlebar chrome: renders the titlebar region of the shell layout config
 * (elements are registered in lib/shell-layout.ts, editable in layout edit
 * mode). The menubar, location switcher, omnibar etc. are elements now.
 * A region listed in the config's hiddenRegions renders no bar at all
 * (general customisation; edit mode still shows it for editing).
 * `window.customTitleBarVisibility` composes on top: `never` hides the
 * bar, `windowed` hides it while fullscreen, `auto` is stock;
 * `window.titleBarStyle: native` hides it too (OS/browser chrome is
 * the title bar, the window frame owns it), composing the same way.
 * Edit mode always shows it so it stays configurable.
 */
export function TitleBar() {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'titlebar'));
  const editMode = useAppStore((state) => state.shellEditMode);
  const visibility = resolveCustomTitleBarVisibility(useSetting('window.customTitleBarVisibility'));
  const nativeStyle = resolveTitleBarStyle(useSetting('window.titleBarStyle')) === 'native';
  const [fullscreen, setFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  // Window activity stamp: html[data-window-active] drives the inactive
  // title bar colour (--titlebar-inactive-background) in index.css.
  useEffect(() => {
    const stamp = () => {
      document.documentElement.dataset.windowActive = String(document.hasFocus());
    };
    stamp();
    window.addEventListener('focus', stamp);
    window.addEventListener('blur', stamp);
    return () => {
      window.removeEventListener('focus', stamp);
      window.removeEventListener('blur', stamp);
      delete document.documentElement.dataset.windowActive;
    };
  }, []);
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  // Window activity stamp: html[data-window-active] drives the inactive
  // title bar colour (--titlebar-inactive-background) in index.css.
  useEffect(() => {
    const stamp = () => {
      document.documentElement.dataset.windowActive = String(document.hasFocus());
    };
    stamp();
    window.addEventListener('focus', stamp);
    window.addEventListener('blur', stamp);
    return () => {
      window.removeEventListener('focus', stamp);
      window.removeEventListener('blur', stamp);
      delete document.documentElement.dataset.windowActive;
    };
  }, []);
  const settingHidden =
    nativeStyle || visibility === 'never' || (visibility === 'windowed' && fullscreen);
  if ((hidden || settingHidden) && !editMode) return null;
  return (
    <header
      data-shell-titlebar
      data-shell-region-chrome="titlebar"
      className="relative z-20 flex h-(--titlebar-height-px) shrink-0 items-center bg-(--titlebar-background) px-(--shell-spacing) text-(--titlebar-foreground) border-b border-(--titlebar-border) select-none"
    >
      <ShellRegion region="titlebar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </header>
  );
}

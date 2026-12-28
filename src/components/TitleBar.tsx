import { useEffect, useState } from 'react';
import { ShellRegion } from '@/components/ShellLayout';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { resolveCustomTitleBarVisibility } from '@/lib/workbench-options/resolve-custom-title-bar-visibility';
import { resolveTitleBarStyle } from '@/lib/workbench-options/resolve-title-bar-style';
import { useAppStore } from '@/store/app-store';

/**
 * Titlebar chrome: renders the titlebar region of the shell layout config
 * (elements are registered in lib/shell-layout.ts, editable in layout edit
 * mode). The menubar, location switcher, omnibar etc. are elements now.
 * A region listed in the config's hiddenRegions renders no bar at all
 * (general customisation; edit mode still shows it for editing).
 * `window.customTitleBarVisibility` composes on top: `never` hides the
 * bar, `windowed` hides it while fullscreen, `auto` is stock; edit
 * mode always shows it so it stays configurable.
 * `window.titleBarStyle: native` also hides the custom bar (the
 * window frame owns it), composing the same way.
 */
export function TitleBar() {
  const hidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'titlebar'));
  const editMode = useAppStore((state) => state.shellEditMode);
  const visibility = resolveCustomTitleBarVisibility(useSetting('window.customTitleBarVisibility'));
  const titleBarStyle = resolveTitleBarStyle(useSetting('window.titleBarStyle'));
  const [fullscreen, setFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const settingHidden =
    titleBarStyle === 'native' ||
    visibility === 'never' ||
    (visibility === 'windowed' && fullscreen);
  if ((hidden || settingHidden) && !editMode) return null;
  return (
    <header
      className="relative z-20 flex h-(--titlebar-height-px) shrink-0 items-center px-(--shell-spacing) text-(--titlebar-foreground) border-b border-(--titlebar-border) select-none"
      style={{ background: 'var(--titlebar-background)' }}
    >
      <ShellRegion region="titlebar" className="flex-1 gap-(--shell-spacing) self-stretch" />
    </header>
  );
}
 * bar, `windowed` hides it while fullscreen, `auto` is stock;
 * `window.titleBarStyle: native` hides it too (OS/browser chrome is
 * the title bar). Edit mode always shows it so it stays configurable.
  const nativeStyle = resolveTitleBarStyle(useSetting('window.titleBarStyle')) === 'native';
  // Window activity stamp: html[data-window-active] drives the inactive
  // title bar colour (--titlebar-inactive-background) in index.css.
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
    nativeStyle || visibility === 'never' || (visibility === 'windowed' && fullscreen);
      data-shell-titlebar
      className="relative z-20 flex h-(--titlebar-height-px) shrink-0 items-center bg-(--titlebar-background) px-(--shell-spacing) text-(--titlebar-foreground) border-b border-(--titlebar-border) select-none"

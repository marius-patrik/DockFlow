import { resolveCustomTitleBarVisibility } from '@dockflow/plugin-preferences/functions/resolve-custom-title-bar-visibility';
import { resolveTitleBarStyle } from '@dockflow/plugin-preferences/functions/resolve-title-bar-style';
import { useEffect, useState } from 'react';
import { TopShellBars } from '@/components/shell-bar';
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
  // Generic top bars (#1897): titlebar instance, then the toolbar bar
  // below it. Titlebar-specific settings hide only the titlebar
  // instance; the toolbar bar follows its own visibility/emptiness.
  void hidden;
  void editMode;
  return <TopShellBars titlebarHiddenBySetting={settingHidden} />;
}

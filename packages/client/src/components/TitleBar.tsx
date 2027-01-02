import { resolveCustomTitleBarVisibility } from '@dockflow/plugin-preferences/functions/resolve-custom-title-bar-visibility';
import { resolveTitleBarStyle } from '@dockflow/plugin-preferences/functions/resolve-title-bar-style';
import { useEffect, useState } from 'react';
import { PlacementShellBars, ShellBarById } from '@/components/shell-bar';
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
export function TitleBar({
  includeSiblingTopBars = false,
}: {
  /** Legacy arrangement only: the declarative tree mounts every top
   * bar at its own container, so siblings must not render here too
   * (that doubled the toolbar bar). */
  includeSiblingTopBars?: boolean;
} = {}) {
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
  // This surface is the titlebar instance only (#1897): the toolbar
  // bar and user top bars are sibling instances with their own
  // containers/hosts. Titlebar-specific settings hide only this bar.
  void hidden;
  return (
    <>
      {settingHidden && !editMode ? null : <ShellBarById id="titlebar" />}
      {includeSiblingTopBars ? <PlacementShellBars placement="top" exclude={['titlebar']} /> : null}
    </>
  );
}

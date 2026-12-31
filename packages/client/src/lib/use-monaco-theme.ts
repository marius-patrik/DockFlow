import '@dockflow/plugin-code/functions/monaco';
import { buildMonacoTheme } from '@dockflow/plugin-code/functions/build-monaco-theme';
import * as monaco from 'monaco-editor';
import { useEffect } from 'react';
import { useSetting } from '@/lib/use-setting';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';

/**
 * Apply the Dockflow Monaco theme and keep it applied: re-derives when the
 * resolved mode, theme stack, accent, density or highlight style change,
 * and whenever <html> style/class/data attributes mutate (profile applies
 * and theme-editor edits land there even if a setting identity is reused).
 */
export function useMonacoTheme(): string {
  const resolvedTheme = useResolvedTheme();
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const accentColor = useSetting<unknown>('appearance.accentColor');
  const density = useSetting<unknown>('appearance.density');
  const highlightStyle = useSetting<unknown>('appearance.highlightStyle');
  useEffect(() => {
    void [themeVars, accentColor, density, highlightStyle]; // trigger only: settings re-apply theme from CSS vars
    const dark = resolvedTheme === 'dark';
    const apply = () => {
      try {
        monaco.editor.defineTheme('dockflow', buildMonacoTheme(dark));
        monaco.editor.setTheme('dockflow');
      } catch (error) {
        // A bad theme variable must never crash a panel; keep the base theme.
        console.warn('Dockflow Monaco theme failed, keeping base theme', error);
        try {
          monaco.editor.setTheme(dark ? 'vs-dark' : 'vs');
        } catch {
          // Nothing sensible left to do.
        }
      }
    };
    apply();
    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(apply);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'class', 'data-density', 'data-highlight-style'],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [resolvedTheme, themeVars, accentColor, density, highlightStyle]);
  return 'dockflow';
}

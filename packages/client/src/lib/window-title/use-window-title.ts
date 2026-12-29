import { useEffect, useState } from 'react';
import i18n from '@/i18n';
import { panelTitle } from '@/lib/layout';
import { useAppStore } from '@/store/app-store';
import { buildFaviconSvg } from './build-favicon-svg';
import { buildWindowTitle } from './build-window-title';
import { countDirtyFiles } from './count-dirty-files';

/**
 * Keeps the browser/OS window identity honest (UX phase 8): document
 * title = active panel + workspace + dirty dot, favicon recolours with
 * the theme and gains a dot while unsaved, and reload/close asks for
 * confirmation while any editor file is dirty. Subscriptions select
 * primitives so the shell never re-renders on unrelated store churn.
 */
export function useWindowTitle(): void {
  const activePanelId = useAppStore((state) => state.activePanelId);
  const dirtyCount = useAppStore((state) => countDirtyFiles(state.dirtyFiles));
  const workspaceLabel = useAppStore((state) => state.activeRepo.label);
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const [language, setLanguage] = useState(i18n.language);

  useEffect(() => {
    const onLanguage = (next: string) => setLanguage(next);
    i18n.on('languageChanged', onLanguage);
    return () => {
      i18n.off('languageChanged', onLanguage);
    };
  }, []);

  useEffect(() => {
    void language; // panelTitle resolves through i18n; re-run on switch
    document.title = buildWindowTitle({
      panelTitle: activePanelId ? panelTitle(activePanelId) : null,
      workspaceLabel,
      dirtyCount,
    });
  }, [activePanelId, workspaceLabel, dirtyCount, language]);

  useEffect(() => {
    void resolvedTheme; // theme vars change with it; re-read below
    const styles = getComputedStyle(document.documentElement);
    const href = buildFaviconSvg(
      dirtyCount > 0,
      styles.getPropertyValue('--primary'),
      styles.getPropertyValue('--primary-foreground'),
    );
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.append(link);
    }
    if (link.href !== href) link.href = href;
  }, [dirtyCount, resolvedTheme]);

  useEffect(() => {
    if (dirtyCount === 0) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Legacy browsers need returnValue set to show the prompt.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirtyCount]);
}

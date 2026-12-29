import { cn } from 'cn';
import { Star } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TruncatedText } from '@/components/TruncatedText';
import { Button } from '@/components/ui/button';
import { openBrowserTab } from '@/lib/browser-engine/open-browser-tab';
import { panelCatalogueIds } from '@/lib/discoverability/panel-catalogue-ids';
import { editorInTabOrder } from '@/lib/editor-tab-cycle';
import { useKeyCommand } from '@/lib/keybindings';
import {
  activatePanelById,
  openFileInEditor,
  openPanel,
  type PanelId,
  panelTitle,
  pathFromPanelId,
} from '@/lib/layout';
import { cycleMruIndex } from '@/lib/mru-tabs';
import { buildSwitcherEntries, type SwitcherEntry } from '@/lib/switcher/build-switcher-entries';
import { loadRecentConversations } from '@/lib/switcher/load-recent-conversations';
import { loadRecentEntities } from '@/lib/switcher/load-recent-entities';
import { loadSwitcherFavourites } from '@/lib/switcher/load-switcher-favourites';
import { saveSwitcherFavourites } from '@/lib/switcher/save-switcher-favourites';
import { toggleSwitcherFavourite } from '@/lib/switcher/toggle-switcher-favourite';
import { useAppStore } from '@/store/app-store';

/**
 * Working-files MRU quick open (Ctrl+Tab / Ctrl+Shift+Tab), VS Code
 * style, general to every profile: hold the modifier and keep tapping
 * Tab to cycle the highlight; releasing the modifier (or Enter /
 * click) opens the highlighted entry, Esc cancels. One switcher for
 * recently used + favourites across panels (UX §2): open panels in
 * MRU order, then closed recents — files (diagrams included), agent
 * conversations, database tables and browser sites — with favourites
 * (star button or F while open, persisted) pinned first whether open
 * or closed. Commands are rebindable in Preferences → Keybindings.
 */
export function MruSwitcher() {
  const { t } = useTranslation();
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const [candidates, setCandidates] = useState<SwitcherEntry[] | null>(null);
  const [index, setIndex] = useState(0);
  const [favourites, setFavourites] = useState<string[]>(loadSwitcherFavourites);
  const stateRef = useRef({ candidates, index, favourites });
  stateRef.current = { candidates, index, favourites };

  const toggleFavourite = useCallback((key: string) => {
    const next = toggleSwitcherFavourite(stateRef.current.favourites, key);
    setFavourites(next);
    saveSwitcherFavourites(next);
  }, []);

  const openEntry = useCallback((entry: SwitcherEntry) => {
    const store = useAppStore.getState();
    switch (entry.kind) {
      case 'panel':
        if (entry.open) activatePanelById(entry.id);
        else openPanel(entry.id as PanelId);
        break;
      case 'file':
        openFileInEditor(entry.id, { permanent: true });
        break;
      case 'conversation':
        store.requestConversation(Number(entry.id));
        openPanel('agent');
        break;
      case 'table': {
        const dot = entry.id.indexOf('.');
        store.requestDbTable(entry.id.slice(0, dot), entry.id.slice(dot + 1));
        openPanel('data');
        break;
      }
      case 'site':
        openBrowserTab({ url: entry.id, title: entry.label });
        break;
    }
  }, []);

  const commit = useCallback(() => {
    const { candidates: list, index: selected } = stateRef.current;
    setCandidates(null);
    const entry = list?.[selected];
    if (entry) openEntry(entry);
  }, [openEntry]);

  const cycle = useCallback((delta: number) => {
    const { candidates: list, index: selected } = stateRef.current;
    if (list) {
      setIndex(cycleMruIndex(selected, delta, list.length));
      return;
    }
    const store = useAppStore.getState();
    const next = buildSwitcherEntries({
      openIds: store.panelIds,
      mru: store.panelMru,
      activeId: store.activePanelId,
      favourites: stateRef.current.favourites,
      recentFiles: store.recentFiles,
      conversations: loadRecentConversations(),
      recentEntities: loadRecentEntities(),
      panelIds: panelCatalogueIds(),
    });
    if (next.length === 0) return;
    setCandidates(next);
    setIndex(delta < 0 ? next.length - 1 : 0);
  }, []);

  useKeyCommand({
    id: 'window.next-editor',
    label: 'Next editor (MRU)',
    category: 'Window',
    defaultBinding: 'mod+tab',
    allowInInput: true,
    handler: () => cycle(1),
  });
  useKeyCommand({
    id: 'window.previous-editor',
    label: 'Previous editor (MRU)',
    category: 'Window',
    defaultBinding: 'mod+shift+tab',
    allowInInput: true,
    handler: () => cycle(-1),
  });
  // Tab-order cycling (VS Code Ctrl+PageDown/PageUp): immediate
  // activation, no switcher overlay — distinct from MRU above.
  const cycleTabOrder = useCallback((delta: 1 | -1) => {
    const store = useAppStore.getState();
    const id = editorInTabOrder(store.panelIds, store.activePanelId, delta);
    if (id) activatePanelById(id);
  }, []);
  useKeyCommand({
    id: 'window.next-editor-in-tab-order',
    label: 'Next editor in tab order',
    category: 'Window',
    defaultBinding: 'mod+pagedown',
    allowInInput: true,
    handler: () => cycleTabOrder(1),
  });
  useKeyCommand({
    id: 'window.previous-editor-in-tab-order',
    label: 'Previous editor in tab order',
    category: 'Window',
    defaultBinding: 'mod+pageup',
    allowInInput: true,
    handler: () => cycleTabOrder(-1),
  });

  useEffect(() => {
    if (!candidates) return;
    const onKeyUp = (event: KeyboardEvent) => {
      // Releasing the modifier commits, like VS Code.
      if (event.key === 'Control' || event.key === 'Meta') commit();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setCandidates(null);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        commit();
      } else if (event.key.toLowerCase() === 'f' && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        event.stopPropagation();
        const entry = stateRef.current.candidates?.[stateRef.current.index];
        if (entry) toggleFavourite(entry.key);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        cycle(event.key === 'ArrowDown' ? 1 : -1);
      }
    };
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [candidates, commit, cycle, toggleFavourite]);

  if (!candidates) return null;
  return (
    <div
      data-mru-switcher
      role="dialog"
      aria-label={t('mruSwitcher.label', { defaultValue: 'Switch editor' })}
      className="fixed left-1/2 top-[12%] z-[90] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-[var(--palette-radius,var(--dialog-radius))] border border-border bg-popover text-popover-foreground shadow-[var(--palette-shadow,var(--dialog-shadow))]"
    >
      <ul className="max-h-[50vh] overflow-y-auto p-1">
        {candidates.map((entry, i) => {
          const path = entry.kind === 'panel' ? pathFromPanelId(entry.id) : null;
          const dirty = path ? Boolean(dirtyFiles[path]) : false;
          const favourite = favourites.includes(entry.key);
          const label =
            entry.kind === 'panel'
              ? panelTitle(entry.id)
              : entry.label || t('mruSwitcher.untitledConversation');
          const detail = path ?? entry.detail;
          return (
            <li
              key={entry.key}
              data-highlight-active={i === index || undefined}
              className="flex items-center rounded-[var(--menu-item-radius)]"
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-current={i === index || undefined}
                data-mru-candidate={entry.key}
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm"
                onMouseEnter={() => setIndex(i)}
                onClick={commit}
              >
                <span className="shrink-0 rounded-(--badge-radius) bg-accent px-1.5 py-0.5 text-micro text-accent-foreground">
                  {t(`mruSwitcher.kind.${entry.kind}`)}
                </span>
                <TruncatedText text={label} className="flex-1" />
                {detail ? (
                  <TruncatedText
                    text={detail}
                    className="max-w-[45%] text-xs text-muted-foreground"
                  />
                ) : null}
                {dirty ? (
                  <span className="size-2 shrink-0 rounded-full bg-current">
                    <span className="sr-only">
                      {t('mruSwitcher.unsaved', { defaultValue: 'Unsaved changes' })}
                    </span>
                  </span>
                ) : null}
              </Button>
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-pressed={favourite}
                aria-label={t(favourite ? 'mruSwitcher.unfavourite' : 'mruSwitcher.favourite', {
                  defaultValue: favourite ? 'Remove from favourites' : 'Add to favourites',
                })}
                data-mru-favourite={entry.key}
                className="shrink-0 rounded-[var(--menu-item-radius)] px-2 py-1.5"
                onMouseEnter={() => setIndex(i)}
                onClick={() => toggleFavourite(entry.key)}
              >
                <Star aria-hidden className={cn('size-4', favourite && 'fill-current')} />
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

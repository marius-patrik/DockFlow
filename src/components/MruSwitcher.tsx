import { cn } from 'cn';
import { Star } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TruncatedText } from '@/components/TruncatedText';
import { Button } from '@/components/ui/button';
import { editorInTabOrder } from '@/lib/editor-tab-cycle';
import { useKeyCommand } from '@/lib/keybindings';
import { loadMirror, saveMirror } from '@/components/agent/api';
import {
  activatePanelById,
  openFileInEditor,
  openPanel,
  panelTitle,
  pathFromPanelId,
} from '@/lib/layout';
import { cycleMruIndex } from '@/lib/mru-tabs';
import { loadSwitcherFavourites } from '@/lib/switcher/load-switcher-favourites';
import { buildSwitcherCandidates } from '@/lib/switcher/build-switcher-candidates';
import type { SwitcherCandidate } from '@/lib/switcher/switcher-candidate';
import { saveSwitcherFavourites } from '@/lib/switcher/save-switcher-favourites';
import { toggleSwitcherFavourite } from '@/lib/switcher/toggle-switcher-favourite';
import { useAppStore } from '@/store/app-store';

/**
 * Working-files MRU quick open (Ctrl+Tab / Ctrl+Shift+Tab), VS Code
 * style, general to every profile: hold the modifier and keep tapping
 * Tab to cycle the highlight through open panels most-recent-first;
 * releasing the modifier (or Enter / click) activates the highlighted
 * panel, Esc cancels. Closed recent files and Agent conversations
 * follow the open panels and reopen on commit. Favourites (star
 * button or F while open) pin to the top and persist. Commands are
 * rebindable in
 * Settings → Keybindings like every other command.
 */
export function MruSwitcher() {
  const { t } = useTranslation();
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const [candidates, setCandidates] = useState<SwitcherCandidate[] | null>(null);
  const [index, setIndex] = useState(0);
  const [favourites, setFavourites] = useState<string[]>(loadSwitcherFavourites);
  const stateRef = useRef({ candidates, index, favourites });
  stateRef.current = { candidates, index, favourites };

  const toggleFavourite = useCallback((id: string) => {
    const next = toggleSwitcherFavourite(stateRef.current.favourites, id);
    setFavourites(next);
    saveSwitcherFavourites(next);
  }, []);

  const commit = useCallback(() => {
    const { candidates: list, index: selected } = stateRef.current;
    setCandidates(null);
    const row = list?.[selected];
    if (!row) return;
    if (row.kind === 'file') openFileInEditor(row.target, { permanent: true });
    else if (row.kind === 'chat') {
      saveMirror({ selectedId: Number(row.target) });
      openPanel('agent');
    } else activatePanelById(row.target);
  }, []);

  const cycle = useCallback((delta: number) => {
    const { candidates: list, index: selected } = stateRef.current;
    if (list) {
      setIndex(cycleMruIndex(selected, delta, list.length));
      return;
    }
    const store = useAppStore.getState();
    const mirror = loadMirror();
    const next = buildSwitcherCandidates({
      openIds: store.panelIds,
      mru: store.panelMru,
      activeId: store.activePanelId,
      favourites: stateRef.current.favourites,
      recentFiles: store.recentFiles,
      openFiles: store.openFiles,
      conversations: mirror.conversations
        .filter((conversation) => !conversation.archivedAt && !conversation.deletedAt)
        .map((conversation) => ({ id: conversation.id, title: conversation.title })),
      selectedConversationId: mirror.selectedId,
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
        const row = stateRef.current.candidates?.[stateRef.current.index];
        if (row) toggleFavourite(row.id);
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
        {candidates.map((row, i) => {
          const id = row.id;
          const path = row.kind === 'panel' ? pathFromPanelId(id) : null;
          const dirty = path ? Boolean(dirtyFiles[path]) : false;
          const favourite = favourites.includes(id);
          const label =
            row.kind === 'panel'
              ? panelTitle(id)
              : row.label ||
                t('mruSwitcher.untitledChat', { defaultValue: 'Untitled conversation' });
          const detail = row.kind === 'file' ? row.detail : path;
          return (
            <li
              key={id}
              data-highlight-active={i === index || undefined}
              className="flex items-center rounded-[var(--menu-item-radius)]"
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                aria-current={i === index || undefined}
                data-mru-candidate={id}
                className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm"
                onMouseEnter={() => setIndex(i)}
                onClick={commit}
              >
                <TruncatedText text={label} className="flex-1" />
                {row.kind !== 'panel' ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t(row.kind === 'file' ? 'mruSwitcher.recentFile' : 'mruSwitcher.recentChat', {
                      defaultValue: row.kind === 'file' ? 'Recent file' : 'Recent chat',
                    })}
                  </span>
                ) : null}
                {detail ? (
                  <TruncatedText
                    text={detail}
                    className="max-w-[55%] text-xs text-muted-foreground"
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
                data-mru-favourite={id}
                className="shrink-0 rounded-[var(--menu-item-radius)] px-2 py-1.5"
                onMouseEnter={() => setIndex(i)}
                onClick={() => toggleFavourite(id)}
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

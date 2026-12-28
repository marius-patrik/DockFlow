import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TruncatedText } from '@/components/TruncatedText';
import { editorInTabOrder } from '@/lib/editor-tab-cycle';
import { useKeyCommand } from '@/lib/keybindings';
import { activatePanelById, panelTitle, pathFromPanelId } from '@/lib/layout';
import { cycleMruIndex, mruCandidates } from '@/lib/mru-tabs';
import { useAppStore } from '@/store/app-store';

/**
 * Working-files MRU quick open (Ctrl+Tab / Ctrl+Shift+Tab), VS Code
 * style, general to every profile: hold the modifier and keep tapping
 * Tab to cycle the highlight through open panels most-recent-first;
 * releasing the modifier (or Enter / click) activates the highlighted
 * panel, Esc cancels. Commands are rebindable in Settings →
 * Keybindings like every other command.
 */
export function MruSwitcher() {
  const { t } = useTranslation();
  const dirtyFiles = useAppStore((state) => state.dirtyFiles);
  const [candidates, setCandidates] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const stateRef = useRef({ candidates, index });
  stateRef.current = { candidates, index };

  const commit = useCallback(() => {
    const { candidates: list, index: selected } = stateRef.current;
    setCandidates(null);
    const id = list?.[selected];
    if (id) activatePanelById(id);
  }, []);

  const cycle = useCallback((delta: number) => {
    const { candidates: list, index: selected } = stateRef.current;
    if (list) {
      setIndex(cycleMruIndex(selected, delta, list.length));
      return;
    }
    const store = useAppStore.getState();
    const next = mruCandidates(store.panelIds, store.panelMru, store.activePanelId);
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
  }, [candidates, commit, cycle]);

  if (!candidates) return null;
  return (
    <div
      data-mru-switcher
      role="dialog"
      aria-label={t('mruSwitcher.label', { defaultValue: 'Switch editor' })}
      className="fixed left-1/2 top-[12%] z-[90] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-[var(--palette-radius,var(--dialog-radius))] border border-border bg-popover text-popover-foreground shadow-[var(--palette-shadow,var(--dialog-shadow))]"
    >
      <ul className="max-h-[50vh] overflow-y-auto p-1">
        {candidates.map((id, i) => {
          const path = pathFromPanelId(id);
          const dirty = path ? Boolean(dirtyFiles[path]) : false;
          return (
            <li key={id}>
              <button
                type="button"
                aria-current={i === index || undefined}
                data-mru-candidate={id}
                className={cn(
                  'flex w-full items-center gap-2 rounded-[var(--menu-item-radius)] px-2 py-1.5 text-left text-sm',
                  i === index && 'bg-accent text-accent-foreground',
                )}
                onMouseEnter={() => setIndex(i)}
                onClick={commit}
              >
                <TruncatedText text={panelTitle(id)} className="flex-1" />
                {path ? (
                  <TruncatedText
                    text={path}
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
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

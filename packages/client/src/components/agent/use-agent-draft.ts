import { useCallback, useEffect, useRef, useState } from 'react';
import { readAgentDraft } from '@/lib/agent-drafts/read-agent-draft';
import { writeAgentDraft } from '@/lib/agent-drafts/write-agent-draft';

const WRITE_DEBOUNCE_MS = 300;

/**
 * Composer draft with recovery (UX phase 27,
 * .agents/notes/plans/ux-phase27.md). The saved draft loads synchronously so
 * the composer never flashes empty; typing writes debounced with a
 * flush on unmount (switching conversation mid-sentence keeps the
 * text); clearing — send, cancel edit — writes through immediately
 * so a sent message can never resurrect as a draft. `restored` is
 * true while an untouched recovered draft is showing, for the
 * "Draft restored" notice; any edit or clear turns it off.
 */
export function useAgentDraft(draftId: string): {
  draft: string;
  setDraft: (value: string) => void;
  appendDraft: (transform: (draft: string) => string) => void;
  restored: boolean;
} {
  const [draft, setDraftState] = useState(() => readAgentDraft(draftId));
  const [restored, setRestored] = useState(() => draft !== '');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<string | null>(null);
  const draftIdRef = useRef(draftId);
  draftIdRef.current = draftId;
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingRef.current !== null) {
      writeAgentDraft(draftIdRef.current, pendingRef.current);
      pendingRef.current = null;
    }
  }, []);

  // Flush on unmount (conversation switch, panel close). Reload and
  // crash are covered by the debounce having already written, plus
  // the pagehide flush below for the last <300 ms of typing.
  useEffect(() => flush, [flush]);
  useEffect(() => {
    const onPageHide = () => flush();
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [flush]);

  const setDraft = useCallback(
    (value: string) => {
      setDraftState(value);
      setRestored(false);
      if (value.trim() === '') {
        // Send/cancel: clear storage now, cancel any pending write.
        pendingRef.current = null;
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        writeAgentDraft(draftIdRef.current, '');
        return;
      }
      pendingRef.current = value;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, WRITE_DEBOUNCE_MS);
    },
    [flush],
  );

  // Transform the live draft (quote-to-composer): reads through a ref so
  // memoised message rows never append to a stale draft snapshot.
  const appendDraft = useCallback(
    (transform: (draft: string) => string) => setDraft(transform(draftRef.current)),
    [setDraft],
  );

  return { draft, setDraft, appendDraft, restored };
}

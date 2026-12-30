import { nextTriageIndex } from '@dockflow/lib/panel-ux/next-triage-index';
import { type KeyboardEvent, useCallback, useRef, useState } from 'react';
import { triageActionForKey } from '../../functions/github-triage/triage-action-for-key';
import type { TriageAction } from '../../functions/github-triage/triage-types';

/**
 * Keyboard triage for a GitHub list, matching the issue/PR roving-focus
 * flow: j/k and arrows move focus between rows (`data-triage-row`),
 * Home/End jump, Enter opens natively via the row button, and surface
 * actions (o open, e done, r read, s save) act on the focused row.
 * Attach `containerRef` to the list container and `onKeyDown` +
 * roving `tabIndex` + `onFocus` to each row's main button.
 */
export function useTriageList({
  count,
  supported,
  onAction,
}: {
  count: number;
  supported: readonly TriageAction[];
  onAction: (action: TriageAction, index: number) => void;
}) {
  const [index, setIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const clamped = count > 0 ? Math.min(index, count - 1) : 0;

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'Enter') return; // native button activation opens
      const target = event.target as HTMLElement;
      const action = triageActionForKey(
        {
          key: event.key,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          altKey: event.altKey,
          targetTagName: target.tagName,
          targetIsContentEditable: target.isContentEditable,
        },
        supported,
      );
      if (!action || count === 0) return;
      event.preventDefault();
      const moved = nextTriageIndex(clamped, count, event.key);
      if (moved !== null) {
        setIndex(moved);
        containerRef.current?.querySelectorAll<HTMLElement>('[data-triage-row]')[moved]?.focus();
      } else {
        onAction(action, clamped);
      }
    },
    [clamped, count, onAction, supported],
  );

  return { index: clamped, setIndex, containerRef, onKeyDown };
}

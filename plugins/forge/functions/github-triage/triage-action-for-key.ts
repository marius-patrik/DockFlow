import type { TriageAction } from './triage-types';

function actionForKey(key: string): TriageAction | null {
  switch (key) {
    case 'j':
    case 'ArrowDown':
      return 'next';
    case 'k':
    case 'ArrowUp':
      return 'previous';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    case 'Enter':
    case 'o':
      return 'open';
    case 'e':
      return 'done';
    case 'r':
      return 'read';
    case 's':
      return 'save';
    case 'n':
      return 'create';
    default:
      return null;
  }
}

/**
 * Map a keydown to a triage action, or null when the key is not part of
 * the flow, the surface does not support that action, a modifier chord
 * is held, or focus is in an editable field (typing always wins).
 */
export function triageActionForKey(
  event: {
    key: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    targetTagName?: string;
    targetIsContentEditable?: boolean;
  },
  supported: readonly TriageAction[],
): TriageAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const tag = event.targetTagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null;
  if (event.targetIsContentEditable) return null;
  const action = actionForKey(event.key);
  return action && supported.includes(action) ? action : null;
}

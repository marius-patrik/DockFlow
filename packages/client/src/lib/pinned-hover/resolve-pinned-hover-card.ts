export type PinnedHoverActionId = 'open' | 'close' | 'pin' | 'unpin';

export interface PinnedHoverAction {
  id: PinnedHoverActionId;
  label: string;
}

export interface PinnedHoverCard {
  state: 'active' | 'open' | 'closed';
  stateLabel: string;
  badgeLabel: string | null;
  actions: PinnedHoverAction[];
}

/**
 * What the hover card says and offers for one pinned app: real
 * open/active state, badge count, and the jump-list actions that
 * apply (Close only while open, Pin/Unpin by pinned state).
 */
export function resolvePinnedHoverCard(input: {
  open: boolean;
  active: boolean;
  pinned: boolean;
  badge: number;
}): PinnedHoverCard {
  const state = input.active ? 'active' : input.open ? 'open' : 'closed';
  const actions: PinnedHoverAction[] = [
    { id: 'open', label: input.open ? 'Focus' : 'Open' },
    ...(input.open ? [{ id: 'close' as const, label: 'Close panel' }] : []),
    input.pinned ? { id: 'unpin', label: 'Unpin' } : { id: 'pin', label: 'Pin' },
  ];
  return {
    state,
    stateLabel: state === 'active' ? 'Active' : state === 'open' ? 'Open' : 'Not open',
    badgeLabel:
      Number.isFinite(input.badge) && input.badge > 0
        ? `${Math.floor(input.badge)} unread or changed`
        : null,
    actions,
  };
}

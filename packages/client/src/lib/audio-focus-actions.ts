import type { AudioFocusPolicy, FocusAction, SessionPlayer } from './video-session';

/** When a player starts, what happens to the others. */
export function audioFocusActions(
  players: SessionPlayer[],
  startingId: string,
  policy: AudioFocusPolicy,
  exceptionIds: string[] = [],
): FocusAction[] {
  return players
    .filter((p) => p.id !== startingId && p.playing)
    .map((p) => ({
      playerId: p.id,
      action:
        policy === 'allow-all' || exceptionIds.includes(p.id)
          ? ('keep' as const)
          : policy === 'duck-others'
            ? ('duck' as const)
            : ('pause' as const),
    }));
}

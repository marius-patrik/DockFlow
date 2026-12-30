import type { FinalState } from './backstage';

export function toggleMarkFinal(state: FinalState, now: number): FinalState {
  return state.final ? { final: false, markedAt: null } : { final: true, markedAt: now };
}

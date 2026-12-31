/**
 * Chord capture state machine (UX §15 keybindings editor): the first
 * stroke is held, then either a second stroke completes a two-stroke
 * chord (`mod+k mod+s`, the format the runtime and keybindings.json
 * already speak) or Enter commits the single stroke. Escape cancels
 * at either step. Pure so the editor's key handler stays a shell.
 */
export type ChordCaptureState =
  { phase: 'awaiting-first' } | { phase: 'awaiting-second'; firstStroke: string };

export type ChordCaptureResult =
  | { kind: 'pending'; state: ChordCaptureState }
  | { kind: 'commit'; binding: string }
  | { kind: 'cancel' };

export function advanceChordCapture(
  state: ChordCaptureState,
  input: { stroke: string } | { key: 'Enter' | 'Escape' },
): ChordCaptureResult {
  if ('key' in input) {
    if (input.key === 'Escape') return { kind: 'cancel' };
    // Enter commits the held first stroke as a single binding; with
    // nothing held it is not a binding at all, so keep waiting.
    return state.phase === 'awaiting-second'
      ? { kind: 'commit', binding: state.firstStroke }
      : { kind: 'pending', state };
  }
  if (!input.stroke) return { kind: 'pending', state };
  return state.phase === 'awaiting-first'
    ? { kind: 'pending', state: { phase: 'awaiting-second', firstStroke: input.stroke } }
    : { kind: 'commit', binding: `${state.firstStroke} ${input.stroke}` };
}

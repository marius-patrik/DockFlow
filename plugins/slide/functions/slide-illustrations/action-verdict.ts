import type { SlideShape } from '../slide-model';
import type { ActionVerdict } from './part-02';

export function actionVerdict(shape: SlideShape): ActionVerdict {
  if (shape.actionKind === 'none' || shape.actionOn === 'none') {
    return { recorded: false, executed: false, reason: 'No action setting.' };
  }
  if (shape.actionKind === 'hyperlink') {
    return { recorded: true, executed: false, reason: 'Follows the shape hyperlink.' };
  }
  if (shape.actionKind === 'playSound') {
    return {
      recorded: true,
      executed: false,
      reason: 'Sound action recorded; playback is §3.6 media.',
    };
  }
  return {
    recorded: true,
    executed: false,
    reason:
      'Recorded for round-trip; Dockflow never runs programs, macros or OLE actions from a deck.',
  };
}

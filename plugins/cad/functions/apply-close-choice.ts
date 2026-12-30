import type { CadCloseChoice } from './viewport-interaction';

export function applyCloseChoice(
  choice: CadCloseChoice,
  dirty: boolean,
): { close: boolean; saveFirst: boolean } {
  if (choice === 'cancel') return { close: false, saveFirst: false };
  return { close: true, saveFirst: choice === 'save' && dirty };
}

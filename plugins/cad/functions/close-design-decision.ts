import type { CadCloseChoice } from './viewport-interaction';

export function closeDesignDecision(input: { dirty: boolean; autosaveEnabled: boolean }): {
  prompt: boolean;
  choices: CadCloseChoice[];
  defaultChoice: CadCloseChoice;
} {
  if (!input.dirty) return { prompt: false, choices: ['discard'], defaultChoice: 'discard' };
  return {
    prompt: true,
    choices: ['save', 'discard', 'cancel'],
    defaultChoice: input.autosaveEnabled ? 'save' : 'cancel',
  };
}

import type { MacroStep } from './macros';

export function validateMacroStep(step: unknown): step is MacroStep {
  if (!step || typeof step !== 'object') return false;
  const candidate = step as Record<string, unknown>;
  switch (candidate.kind) {
    case 'insert-text':
      return typeof candidate.text === 'string';
    case 'replace-all':
      return (
        typeof candidate.find === 'string' &&
        candidate.find.length > 0 &&
        typeof candidate.replace === 'string'
      );
    case 'toggle-mark':
      return ['bold', 'italic', 'underline'].includes(String(candidate.mark));
    case 'set-alignment':
      return ['left', 'center', 'right', 'justify'].includes(String(candidate.alignment));
    case 'set-heading':
      return [0, 1, 2, 3].includes(Number(candidate.level));
    case 'insert-page-break':
      return true;
    case 'insert-field':
      return typeof candidate.instruction === 'string' && candidate.instruction.length > 0;
    default:
      return false;
  }
}

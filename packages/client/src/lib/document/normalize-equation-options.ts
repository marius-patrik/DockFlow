import type { EquationOptions } from './equations';

export function normalizeEquationOptions(value: unknown): EquationOptions {
  const raw = (value ?? {}) as Partial<EquationOptions>;
  const pick = <T extends string>(entry: unknown, allowed: T[], fallback: T): T =>
    allowed.includes(entry as T) ? (entry as T) : fallback;
  return {
    justification: pick(raw.justification, ['left', 'center', 'right', 'centered-group'], 'center'),
    lineBreaking: pick(
      raw.lineBreaking,
      ['allow', 'before-operator', 'after-operator', 'never'],
      'before-operator',
    ),
    operatorSpacing: pick(raw.operatorSpacing, ['tight', 'normal', 'wide'], 'normal'),
  };
}

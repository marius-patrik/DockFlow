import { equationAllowedIn } from './equation-allowed-in';
import { type EquationContext, type EquationValidation, KNOWN_COMMANDS } from './equations';

export function validateEquation(source: string, context: string = 'body'): EquationValidation {
  const errors: string[] = [];
  const trimmed = source.trim();
  if (!trimmed) errors.push('empty');
  if (source.length > 500) errors.push('too-long');
  let depth = 0;
  for (const char of source) {
    if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    if (depth < 0) break;
  }
  if (depth !== 0) errors.push('unbalanced-braces');
  if (!equationAllowedIn(context)) errors.push('unknown-context');
  const unknownCommands = [
    ...new Set(
      [...source.matchAll(/\\([A-Za-z]+)/g)]
        .map((match) => match[1] ?? '')
        .filter((c) => c && !KNOWN_COMMANDS.has(c)),
    ),
  ];
  return {
    ok: errors.length === 0,
    errors,
    unknownCommands,
    context: equationAllowedIn(context) ? (context as EquationContext) : 'body',
  };
}

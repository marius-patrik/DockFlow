import { MATH_AUTOCORRECT } from './equations';
import { normalizeMathAutoCorrectOptions } from './normalize-math-auto-correct-options';

export function applyMathAutoCorrect(source: string, options?: unknown): string {
  const normalized = normalizeMathAutoCorrectOptions(options);
  if (!normalized.enabled) return source;
  const table = { ...MATH_AUTOCORRECT, ...normalized.replacements };
  // \frac keeps its structure (Word expands it to a fraction box);
  // every other known command becomes its glyph.
  let out = source.replace(/\\[A-Za-z]+/g, (command) =>
    command === '\\frac' ? command : (table[command] ?? command),
  );
  // \sqrt{…} stays structural too when it has an argument.
  out = out.replace(/√(?=\{)/g, '\\sqrt');
  for (const key of ['->', '<=', '>=', '!=', '+-', '...']) {
    if (table[key]) out = out.split(key).join(table[key]);
  }
  return out;
}

import { FORBIDDEN } from './spice-types';

/**
 * User-supplied SPICE text may define models/subcircuits and analysis
 * directives only. ngspice control blocks can run shell commands, so
 * they are rejected outright — the runner adds its own fixed block.
 */
export function validateSpiceText(text: string): string[] {
  const problems: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('*')) continue;
    if (FORBIDDEN.some((pattern) => pattern.test(trimmed))) {
      problems.push(`Forbidden SPICE line: ${trimmed.slice(0, 80)}`);
    }
  }
  return problems;
}

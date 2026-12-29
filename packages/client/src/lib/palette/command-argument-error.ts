import type { CommandArgument } from './command-argument';

/** Inline error for a palette argument value, or null when it can run. */
export function commandArgumentError(spec: CommandArgument, value: string): string | null {
  if (spec.required !== false && value.trim() === '') return `${spec.prompt} is required`;
  return null;
}

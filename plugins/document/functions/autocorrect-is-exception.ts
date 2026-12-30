import type { AutoCorrectOptions } from './autocorrect';

export function isException(word: string, options: AutoCorrectOptions): boolean {
  return options.exceptions.some((entry) => entry.toLowerCase() === word.toLowerCase());
}

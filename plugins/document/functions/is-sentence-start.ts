import type { AutoCorrectOptions } from './autocorrect';
import { isException } from './autocorrect-is-exception';

/** True when the text before a word ends a sentence (exceptions aware). */
export function isSentenceStart(textBefore: string, options: AutoCorrectOptions): boolean {
  const trimmed = textBefore.replace(/\s+$/, '');
  if (!trimmed) return true;
  if (/[.!?…]["'”’)]?$/.test(trimmed)) {
    const lastWord = trimmed.match(/([\p{L}.]+)["'”’)]?$/u)?.[1] ?? '';
    if (lastWord && isException(lastWord, options)) return false;
    // Single initial (J. Smith) does not end a sentence.
    if (/^\p{Lu}\.$/u.test(lastWord)) return false;
    return true;
  }
  return /\n\s*$/.test(textBefore);
}

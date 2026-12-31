import { PASSPHRASE_WORDS } from './passphrase-words';
import { randomIndex } from './random-index';

export function generatePassphrase(wordCount = 5, separator = '-'): string {
  const words: string[] = [];
  for (let i = 0; i < wordCount; i++) {
    words.push(PASSPHRASE_WORDS[randomIndex(PASSPHRASE_WORDS.length)] ?? '');
  }
  return words.join(separator);
}

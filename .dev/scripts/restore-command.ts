import { shellQuote } from './shell-quote';

export function restoreCommand(walDir: string): string {
  return `cp ${shellQuote(`${walDir}/%f`)} %p`;
}

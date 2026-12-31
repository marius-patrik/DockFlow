import { shellQuote } from './shell-quote';

/**
 * archive_command: copy %p to the archive as %f, refusing to overwrite
 * an already-archived segment (a collision means archive corruption or
 * two clusters sharing one archive — fail loudly, keep the segment).
 */
export function archiveCommand(walDir: string): string {
  const dest = `${walDir}/%f`;
  return `test ! -f ${shellQuote(dest)} && cp %p ${shellQuote(dest)}`;
}

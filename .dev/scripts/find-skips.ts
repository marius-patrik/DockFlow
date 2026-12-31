import { SKIP_PATTERN, type SkipSite } from './flaky-quarantine';
import { stripStringsAndComments } from './strip-strings-and-comments';

export function findSkips(file: string, content: string): SkipSite[] {
  const sites: SkipSite[] = [];
  content.split('\n').forEach((text, index) => {
    if (SKIP_PATTERN.test(stripStringsAndComments(text)))
      sites.push({ file, line: index + 1, text: text.trim() });
  });
  return sites;
}

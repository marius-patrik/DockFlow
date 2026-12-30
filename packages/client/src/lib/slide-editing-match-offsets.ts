import { type FindOptions, WORD_CHAR } from '@dockflow/plugin-slide/functions/slide-editing';

export function matchOffsets(text: string, query: string, options: FindOptions): number[] {
  if (!query) return [];
  const haystack = options.matchCase ? text : text.toLowerCase();
  const needle = options.matchCase ? query : query.toLowerCase();
  const offsets: number[] = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    if (
      !options.wholeWord ||
      (!WORD_CHAR.test(text[at - 1] ?? ' ') && !WORD_CHAR.test(text[at + needle.length] ?? ' '))
    ) {
      offsets.push(at);
    }
    from = at + Math.max(1, needle.length);
  }
  return offsets;
}

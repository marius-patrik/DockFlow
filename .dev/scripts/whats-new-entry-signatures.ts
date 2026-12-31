import { WHATS_NEW_REQUIRED } from './merge-artefacts';
import { parseWhatsNewEntry } from './merge-artefacts-parse-whats-new-entry';
import { tokenizeWhatsNew } from './merge-artefacts-tokenize-whats-new';

/** date/title/surface signature per entry, for cross-part duplicate
 * detection (a union merge can duplicate an entry into another part). */
export function whatsNewEntrySignatures(text: string): { signature: string; line: number }[] {
  const tokens = tokenizeWhatsNew(text);
  let i = tokens.findIndex(
    (t) => t.kind === 'ident' && (t.value === 'WHATS_NEW' || t.value === 'WHATS_NEW_PART'),
  );
  while (i >= 0 && i < tokens.length && !(tokens[i]!.value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) return [];
  i += 2;
  const out: { signature: string; line: number }[] = [];
  let entryIndex = 0;
  while (i < tokens.length && tokens[i]!.value !== ']') {
    if (tokens[i]!.value === ',') {
      i++;
      continue;
    }
    if (tokens[i]!.value !== '{') {
      i++;
      continue;
    }
    const entry = parseWhatsNewEntry(tokens, i, entryIndex++, () => {});
    i = entry.next;
    if (WHATS_NEW_REQUIRED.every((required) => entry.seen.has(required)))
      out.push({
        signature: WHATS_NEW_REQUIRED.map((required) => entry.seen.get(required)?.value).join('\n'),
        line: entry.entryLine,
      });
  }
  return out;
}

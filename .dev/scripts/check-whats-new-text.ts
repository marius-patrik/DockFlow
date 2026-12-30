import { type AddFinding, type MergeArtefactFinding, WHATS_NEW_REQUIRED } from './merge-artefacts';
import { parseWhatsNewEntry } from './merge-artefacts-parse-whats-new-entry';
import { tokenizeWhatsNew } from './merge-artefacts-tokenize-whats-new';

export function checkWhatsNewText(filePath: string, text: string): MergeArtefactFinding[] {
  const findings: MergeArtefactFinding[] = [];
  const add: AddFinding = (rule, line, detail) =>
    findings.push({ rule, path: filePath, line, detail });
  const tokens = tokenizeWhatsNew(text);
  let i = tokens.findIndex(
    (t) => t.kind === 'ident' && (t.value === 'WHATS_NEW' || t.value === 'WHATS_NEW_PART'),
  );
  // Skip the type annotation (`: WhatsNewEntry[]`) up to the `= [`.
  while (i >= 0 && i < tokens.length && !(tokens[i]!.value === '=' && tokens[i + 1]?.value === '['))
    i++;
  if (i < 0 || i >= tokens.length) {
    add('whats-new-missing', 1, 'WHATS_NEW array literal not found');
    return findings;
  }
  i += 2; // past `= [`
  let entryIndex = 0;
  const entrySignatures = new Map<string, number>();
  while (i < tokens.length && tokens[i]!.value !== ']') {
    if (tokens[i]!.value === ',') {
      i++;
      continue;
    }
    if (tokens[i]!.value === '.') {
      // Spread of a part file (`...part01`): its entries are checked in
      // that file, plus cross-part duplicates in scanMergeArtefacts.
      while (tokens[i]?.value === '.') i++;
      if (tokens[i]?.kind === 'ident') i++;
      continue;
    }
    if (tokens[i]!.value !== '{') {
      add(
        'whats-new-fused-entry',
        tokens[i]!.line,
        `entry ${entryIndex}: expected '{', found ${JSON.stringify(tokens[i]!.value)}`,
      );
      i++;
      continue;
    }
    const entry = parseWhatsNewEntry(tokens, i, entryIndex, add);
    i = entry.next;
    for (const required of WHATS_NEW_REQUIRED) {
      if (!entry.seen.has(required))
        add(
          'whats-new-fused-entry',
          entry.entryLine,
          `entry ${entryIndex}: missing '${required}' (fused entries?)`,
        );
    }
    if (WHATS_NEW_REQUIRED.every((required) => entry.seen.has(required))) {
      const signature = WHATS_NEW_REQUIRED.map((required) => entry.seen.get(required)?.value).join(
        '\n',
      );
      const firstAt = entrySignatures.get(signature);
      if (firstAt !== undefined)
        add(
          'whats-new-duplicate-entry',
          entry.entryLine,
          `entry ${entryIndex}: identical date/title/surface to entry ${firstAt} (union merge kept both copies?)`,
        );
      else entrySignatures.set(signature, entryIndex);
    }
    entryIndex++;
  }
  return findings;
}

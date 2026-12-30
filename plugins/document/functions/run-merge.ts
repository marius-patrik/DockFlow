import type { MergeResult, RecipientTable } from './mailings';
import { fold } from './mailings-fold';
import { matchFields } from './match-fields';
import { renderMerge } from './render-merge';
import { validateRecipients } from './validate-recipients';

/**
 * Run a mail merge over the included records. `{{NextRecord}}` /
 * «Next Record» advances to the next included record mid-document
 * (Word NEXT field): fields after it render from the new record,
 * which is consumed and gets no document of its own; advancing past
 * the last record renders the remaining fields empty.
 * `{{NextRecordIf Field=value}}` advances only when the current
 * record's field matches (folded). A `{{SkipIf …}}` document is
 * skipped without consuming any further record.
 */
const NEXT_RECORD =
  /\{\{NextRecord(?:If\s+([^}=]+)=([^}]*))?\}\}|«Next Record(?: If\s+([^»=]+)=([^»]*))?»/g;

export function runMerge(template: string, table: RecipientTable): MergeResult {
  const mapping = matchFields(table.fields);
  const documents: MergeResult['documents'] = [];
  const skipped: number[] = [];
  const included = table.records
    .map((record, index) => ({ record, index }))
    .filter(({ index }) => table.included[index]);
  const skip = template.match(/\{\{SkipIf\s+([^}=]+)=([^}]*)\}\}/);
  const fieldOf = (record: Record<string, string>, field: string): string => {
    const exact = record[field.trim()];
    if (exact !== undefined) return exact;
    const found = Object.keys(record).find((key) => fold(key) === fold(field.trim()));
    return found ? (record[found] as string) : '';
  };
  let cursor = 0;
  while (cursor < included.length) {
    const start = included[cursor] as { record: Record<string, string>; index: number };
    if (
      skip &&
      fold(fieldOf(start.record, skip[1] as string)) === fold((skip[2] as string).trim())
    ) {
      skipped.push(start.index);
      cursor++;
      continue;
    }
    let text = '';
    let last = 0;
    for (const match of template.matchAll(NEXT_RECORD)) {
      const current = included[cursor]?.record ?? {};
      text +=
        renderMerge(template.slice(last, match.index), current, {
          mapping,
          recordNumber: cursor + 1,
        }) ?? '';
      const field = match[1] ?? match[3];
      const value = match[2] ?? match[4];
      if (field === undefined || fold(fieldOf(current, field)) === fold((value ?? '').trim())) {
        cursor++;
      }
      last = (match.index as number) + match[0].length;
    }
    text +=
      renderMerge(template.slice(last), included[cursor]?.record ?? {}, {
        mapping,
        recordNumber: cursor + 1,
      }) ?? '';
    documents.push({ index: start.index, text });
    cursor++;
  }
  return { documents, skipped, issues: validateRecipients(table) };
}

import type { MergeResult, RecipientTable } from './mailings';
import { matchFields } from './match-fields';
import { renderMerge } from './render-merge';
import { validateRecipients } from './validate-recipients';

export function runMerge(template: string, table: RecipientTable): MergeResult {
  const mapping = matchFields(table.fields);
  const documents: MergeResult['documents'] = [];
  const skipped: number[] = [];
  let recordNumber = 0;
  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    recordNumber++;
    const text = renderMerge(template, record, { mapping, recordNumber });
    if (text === null) skipped.push(index);
    else documents.push({ index, text });
  });
  return { documents, skipped, issues: validateRecipients(table) };
}

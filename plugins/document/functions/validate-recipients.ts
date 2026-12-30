import type { RecipientIssue, RecipientTable } from './mailings';
import { get } from './mailings-get';
import { matchFields } from './match-fields';

export function validateRecipients(table: RecipientTable): RecipientIssue[] {
  const mapping = matchFields(table.fields);
  const issues: RecipientIssue[] = [];
  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    const problems: string[] = [];
    if (
      !get(record, mapping, 'FirstName') &&
      !get(record, mapping, 'LastName') &&
      !get(record, mapping, 'Company')
    )
      problems.push('missing-name');
    if (mapping.Address1 && !get(record, mapping, 'Address1')) problems.push('missing-address');
    const email = get(record, mapping, 'Email');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('invalid-email');
    if (problems.length) issues.push({ index, problems });
  });
  return issues;
}

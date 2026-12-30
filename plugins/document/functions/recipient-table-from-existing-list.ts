import { classifyExistingList } from './classify-existing-list';
import type { RecipientTable } from './mailings';
import type { RecipientSourcePlan } from './mailings-recipients';
import { parseRecipientText } from './parse-recipient-text';

/** Parse an existing CSV/TSV list; other routes refuse by name. */
export function recipientTableFromExistingList(
  fileName: string,
  text: string,
): { table: RecipientTable | null; plan: RecipientSourcePlan } {
  const plan = classifyExistingList(fileName);
  if (plan.route !== 'parse-text') return { table: null, plan };
  return { table: parseRecipientText(text), plan };
}

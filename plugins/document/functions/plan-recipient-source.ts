import { classifyExistingList } from './classify-existing-list';
import type { RecipientSourceKind, RecipientSourcePlan } from './mailings-recipients';

/** Plan for the three Select Recipients choices. */
export function planRecipientSource(kind: RecipientSourceKind, fileName = ''): RecipientSourcePlan {
  if (kind === 'new-list') return { kind, format: 'unknown', route: 'type-new' };
  if (kind === 'contacts') return { kind, format: 'outlook-contacts', route: 'contacts' };
  return classifyExistingList(fileName);
}

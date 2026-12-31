/**
 * Document §8 Mailings Select Recipients outcome engine.
 * Pure: turns one Select Recipients choice (type a new list, an
 * existing list file, or contacts) into a recipient table or named
 * issues, over `mailings-recipients.ts`. Binary existing lists keep
 * their named server-convert route and refuse here by name; the
 * dialog in the Mailings bar renders exactly this outcome.
 */
import type { RecipientTable } from './mailings';
import {
  contactsToRecipientTable,
  newAddressList,
  planRecipientSource,
  type RecipientSourceKind,
  type RecipientSourcePlan,
  recipientTableFromExistingList,
} from './mailings-recipients';

export interface RecipientSourceSelection {
  kind: RecipientSourceKind;
  /** Existing-list file name, used to classify the source. */
  fileName?: string;
  /** Existing-list file contents (CSV/TSV text routes only). */
  text?: string;
  /** Contacts source payload: a JSON array of contact records. */
  contactsJson?: string;
}

export interface RecipientSourceOutcome {
  /** Null when the selection refused; issues name why. */
  table: RecipientTable | null;
  plan: RecipientSourcePlan;
  /** Named refusals/warnings; empty on a clean load. */
  issues: string[];
}

export function applyRecipientSourceSelection(
  selection: RecipientSourceSelection,
): RecipientSourceOutcome {
  const plan = planRecipientSource(selection.kind, selection.fileName ?? '');
  if (selection.kind === 'new-list') return { table: newAddressList(), plan, issues: [] };
  if (selection.kind === 'contacts') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(selection.contactsJson ?? '');
    } catch {
      return { table: null, plan, issues: ['invalid-contacts-json'] };
    }
    if (!Array.isArray(parsed)) return { table: null, plan, issues: ['contacts-not-a-list'] };
    const table = contactsToRecipientTable(parsed);
    return { table, plan, issues: table.records.length === 0 ? ['no-contacts'] : [] };
  }
  const { table } = recipientTableFromExistingList(selection.fileName ?? '', selection.text ?? '');
  if (!table) return { table: null, plan, issues: [plan.reason ?? `route:${plan.route}`] };
  return {
    table,
    plan,
    issues: table.records.length === 0 ? ['empty-recipient-list'] : [],
  };
}

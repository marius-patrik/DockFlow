import { CANONICAL_FIELDS, ENVELOPES, LABELS, MERGE_KINDS, WIZARD_STEPS } from './mailings';

export function mailingsCatalogue() {
  return {
    kinds: MERGE_KINDS,
    wizardSteps: [...WIZARD_STEPS],
    canonicalFields: [...CANONICAL_FIELDS],
    envelopes: ENVELOPES,
    labels: LABELS,
    rules: [
      'ask',
      'fill-in',
      'if-then-else',
      'merge-record',
      'merge-sequence',
      'next-record',
      'next-record-if',
      'set-bookmark',
      'skip-record-if',
    ],
    statusOnly: ['send-email', 'print', 'docx-mergefield-roundtrip', 'contacts-source'],
  };
}

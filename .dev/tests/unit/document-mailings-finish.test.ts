import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  finishMergeEmailPlan,
  finishMergePrintPlan,
  finishMergeToDocument,
  mergeTextToHtml,
  selectMergeRecords,
} from '../../../packages/client/src/lib/document/mailings-finish';

const table = parseRecipientText(
  [
    'FirstName,LastName,City,Email',
    'Ján,Novák,Bratislava,jan@example.sk',
    'Eva,Horváthová,Košice,eva@example.sk',
    'Peter,Novák,Žilina,not-an-email',
    'Anna,Kováčová,Prešov,',
    'Mária,Szabó,Nitra,maria@example.sk',
  ].join('\n'),
);
// Eva unchecked: merge sequence is Ján=1, Peter=2, Anna=3, Mária=4.
table.included[1] = false;

const template = 'Dear «FirstName» «LastName»,\n\nYour order ships to «City». (record {{MergeRecord}})';

describe('document mailings finish & merge', () => {
  test('record selection: all, current, and From–To over included sequence', () => {
    expect(selectMergeRecords(table).records.map((r) => r.index)).toEqual([0, 2, 3, 4]);
    expect(selectMergeRecords(table, { kind: 'current', index: 4 }).records).toEqual([
      { index: 4, recordNumber: 4 },
    ]);
    const range = selectMergeRecords(table, { kind: 'range', from: 2, to: 3 });
    expect(range.records).toEqual([
      { index: 2, recordNumber: 2 },
      { index: 3, recordNumber: 3 },
    ]);
    expect(range.issues).toEqual([]);
    // Out-of-range bounds clamp and are named; inverted range selects none.
    const clamped = selectMergeRecords(table, { kind: 'range', from: 3, to: 99 });
    expect(clamped.records.map((r) => r.recordNumber)).toEqual([3, 4]);
    expect(clamped.issues).toEqual(['record-out-of-range:99']);
    expect(selectMergeRecords(table, { kind: 'range', from: 3, to: 2 }).issues).toEqual([
      'range-inverted',
    ]);
    expect(selectMergeRecords(table, { kind: 'current', index: 1 }).issues).toEqual([
      'current-record-not-included:1',
    ]);
  });

  test('merge to new document: one section per record, breaks between', () => {
    const out = finishMergeToDocument(template, table, {
      selection: { kind: 'range', from: 1, to: 2 },
    });
    expect(out.documents.map((d) => d.index)).toEqual([0, 2]);
    expect(out.documents[0]?.text).toContain('Dear Ján Novák');
    expect(out.documents[0]?.text).toContain('(record 1)');
    expect(out.documents[1]?.text).toContain('(record 2)');
    expect(out.documents[0]?.section).toEqual({ breakBefore: 'none', headerFooterLinked: true });
    expect(out.documents[1]?.section).toEqual({
      breakBefore: 'next-page',
      headerFooterLinked: false,
    });
    expect(out.combinedText).toContain('--- section break (next page) ---');
    expect(out.combinedText.indexOf('Ján')).toBeLessThan(out.combinedText.indexOf('Peter'));
    const continuous = finishMergeToDocument(template, table, { sectionBreak: 'continuous' });
    expect(continuous.documents).toHaveLength(4);
    expect(continuous.combinedText).toContain('--- section break (continuous) ---');
  });

  test('SkipIf records are named skipped, not merged', () => {
    const out = finishMergeToDocument('{{SkipIf City=Žilina}}Hi «FirstName»', table);
    expect(out.skipped).toEqual([2]);
    expect(out.documents.map((d) => d.index)).toEqual([0, 3, 4]);
  });

  test('print plan: record range, copies, sheets, status-only', () => {
    const plan = finishMergePrintPlan(template, table, {
      selection: { kind: 'range', from: 2, to: 4 },
      copies: 3,
    });
    expect(plan.status).toBe('status-only');
    expect(plan.reason).toBe('no-print-transport');
    expect(plan.documents).toHaveLength(3);
    expect(plan.copies).toBe(3);
    expect(plan.sheets).toBe(9);
    expect(finishMergePrintPlan(template, table).sheets).toBe(4);
  });

  test('email plan html: To field, merged subject, HTML body, named undeliverable', () => {
    const plan = finishMergeEmailPlan(template, table, {
      subject: 'Shipping to «City», «FirstName»',
      format: 'html',
    });
    expect(plan.status).toBe('status-only');
    expect(plan.reason).toBe('no-mail-transport');
    expect(plan.toField).toBe('Email');
    expect(plan.messages.map((m) => m.to)).toEqual(['jan@example.sk', 'maria@example.sk']);
    expect(plan.messages[0]?.subject).toBe('Shipping to Bratislava, Ján');
    expect(plan.messages[0]?.body).toContain('<p>Dear Ján Novák,</p>');
    expect(plan.messages[0]?.body).toContain('Your order ships to Bratislava.');
    expect(plan.undeliverable).toEqual([
      { index: 2, reason: 'invalid-email-address' },
      { index: 3, reason: 'missing-email-address' },
    ]);
  });

  test('email plan plain and attachment formats, explicit To field', () => {
    const plain = finishMergeEmailPlan(template, table, {
      subject: 'Hi',
      format: 'plain',
      selection: { kind: 'current', index: 0 },
    });
    expect(plain.messages[0]?.body).toContain('Dear Ján Novák,');
    expect(plain.messages[0]?.body).not.toContain('<p>');
    const attached = finishMergeEmailPlan(template, table, {
      subject: 'Hi «FirstName»',
      format: 'attachment',
      attachmentName: 'letter-«LastName»',
      selection: { kind: 'range', from: 1, to: 1 },
    });
    expect(attached.messages[0]?.body).toBe('');
    expect(attached.messages[0]?.attachment?.filename).toBe('letter-Novák.txt');
    expect(attached.messages[0]?.attachment?.contentType).toBe('text/plain');
    expect(attached.messages[0]?.attachment?.text).toContain('Bratislava');
    // Unknown To field falls back to the matched Email field, named.
    const fallback = finishMergeEmailPlan(template, table, {
      subject: 'Hi',
      toField: 'Nope',
      selection: { kind: 'current', index: 0 },
    });
    expect(fallback.toField).toBe('Email');
    expect(fallback.issues).toContain('unknown-to-field:Nope');
    expect(fallback.messages).toHaveLength(1);
  });

  test('merge text to HTML escapes markup and breaks lines', () => {
    expect(mergeTextToHtml('a <b> & "c"\nline2\n\nnext')).toBe(
      '<p>a &lt;b&gt; &amp; &quot;c&quot;<br>line2</p>\n<p>next</p>',
    );
  });
});

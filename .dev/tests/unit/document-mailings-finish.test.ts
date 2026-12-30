import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  finishMergeCatalogue,
  parseRecordRangeSpec,
  planFinishMergeEmail,
  planFinishMergePrint,
  resolveRecordRange,
} from '../../../packages/client/src/lib/document/mailings-finish';

const csv = [
  'FirstName,LastName,City,Email',
  'Ján,Novák,Bratislava,jan@example.sk',
  'Eva,Horváthová,Košice,eva@example.sk',
  'Peter,Kováč,Žilina,',
  'Anna,Szabó,Nitra,not-an-email',
  'Ján,Novák,Trnava,JAN@example.sk',
].join('\n');
const table = parseRecipientText(csv);
const template = 'Dear «FirstName», greetings from {{City}}.';

describe('record range', () => {
  test('custom spec dedupes, sorts and expands ranges', () => {
    expect(parseRecordRangeSpec('5-7,1,3,3', 7)).toEqual({
      positions: [1, 3, 5, 6, 7],
      issues: [],
    });
    expect(parseRecordRangeSpec('all', 3).positions).toEqual([1, 2, 3]);
  });
  test('out-of-range, reversed and junk tokens refuse by name', () => {
    const result = parseRecordRangeSpec('2,9,4-2,soon', 5);
    expect(result.positions).toEqual([2]);
    expect(result.issues).toEqual([
      'record-out-of-range:9',
      'reversed-range:4-2',
      'invalid-range-token:soon',
    ]);
    expect(parseRecordRangeSpec('', 5).issues).toEqual(['empty-range-spec']);
  });
  test('dialog selections resolve against the included count', () => {
    expect(resolveRecordRange(undefined, 3).positions).toEqual([1, 2, 3]);
    expect(resolveRecordRange({ mode: 'current', position: 2 }, 3).positions).toEqual([2]);
    expect(resolveRecordRange({ mode: 'current', position: 4 }, 3).issues).toEqual([
      'record-out-of-range:4',
    ]);
    expect(resolveRecordRange({ mode: 'from-to', from: 2, to: 3 }, 5).positions).toEqual([2, 3]);
    expect(resolveRecordRange({ mode: 'from-to', from: 3, to: 2 }, 5).issues).toEqual([
      'reversed-range:3-2',
    ]);
  });
  test('property: parsed positions are always in bounds, ascending, unique', () => {
    let seed = 43;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let run = 0; run < 200; run++) {
      const total = 1 + Math.floor(next() * 20);
      const tokens = Array.from({ length: 6 }, () => {
        const a = Math.floor(next() * 25);
        return next() < 0.5 ? String(a) : `${a}-${a + Math.floor(next() * 6)}`;
      });
      const { positions } = parseRecordRangeSpec(tokens.join(','), total);
      expect(positions).toEqual([...new Set(positions)].sort((x, y) => x - y));
      for (const position of positions) {
        expect(position).toBeGreaterThanOrEqual(1);
        expect(position).toBeLessThanOrEqual(total);
      }
    }
  });
});

describe('finish merge print plan', () => {
  test('all records plan in order with rendered text', () => {
    const plan = planFinishMergePrint(template, table);
    expect(plan.ok).toBe(true);
    expect(plan.dispatch).toBe('planned');
    expect(plan.jobs.map((job) => job.position)).toEqual([1, 2, 3, 4, 5]);
    expect(plan.jobs[0]?.text).toBe('Dear Ján, greetings from Bratislava.');
    expect(plan.printOrder).toHaveLength(5);
  });
  test('range counts included positions, excluded records never print', () => {
    const partial = { ...table, included: [true, false, true, true, true] };
    const plan = planFinishMergePrint(template, partial, {
      range: { mode: 'from-to', from: 2, to: 3 },
    });
    expect(plan.jobs.map((job) => [job.index, job.position])).toEqual([
      [2, 2],
      [3, 3],
    ]);
    const current = planFinishMergePrint(template, partial, {
      range: { mode: 'current', position: 1 },
    });
    expect(current.jobs.map((job) => job.index)).toEqual([0]);
  });
  test('copies expand collated by set and uncollated by record', () => {
    const collated = planFinishMergePrint(template, table, {
      range: { mode: 'custom', spec: '1-2' },
      copies: 2,
    });
    expect(collated.printOrder.map((entry) => [entry.position, entry.copy])).toEqual([
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ]);
    const uncollated = planFinishMergePrint(template, table, {
      range: { mode: 'custom', spec: '1-2' },
      copies: 2,
      collate: false,
    });
    expect(uncollated.printOrder.map((entry) => [entry.position, entry.copy])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
  });
  test('skip rule, invalid copies and empty selection refuse by name', () => {
    const skipped = planFinishMergePrint('{{SkipIf City=Košice}}Hi «FirstName»', table);
    expect(skipped.skipped).toEqual([1]);
    expect(skipped.jobs).toHaveLength(4);
    const badCopies = planFinishMergePrint(template, table, { copies: 0 });
    expect(badCopies.ok).toBe(false);
    expect(badCopies.issues).toEqual(['invalid-copies:0']);
    expect(badCopies.printOrder).toEqual([]);
    const none = planFinishMergePrint(template, {
      ...table,
      included: table.records.map(() => false),
    });
    expect(none.ok).toBe(false);
    expect(none.issues).toEqual(['no-included-records']);
  });
});

describe('finish merge email plan', () => {
  test('messages render To, subject and body per record', () => {
    const plan = planFinishMergeEmail(template, table, {
      subject: 'Hello «FirstName» from {{City}}',
      range: { mode: 'custom', spec: '1-2' },
    });
    expect(plan.ok).toBe(true);
    expect(plan.messages).toEqual([
      {
        index: 0,
        position: 1,
        to: 'jan@example.sk',
        subject: 'Hello Ján from Bratislava',
        body: 'Dear Ján, greetings from Bratislava.',
        format: 'html',
        bodyPlacement: 'inline',
      },
      {
        index: 1,
        position: 2,
        to: 'eva@example.sk',
        subject: 'Hello Eva from Košice',
        body: 'Dear Eva, greetings from Košice.',
        format: 'html',
        bodyPlacement: 'inline',
      },
    ]);
  });
  test('missing and invalid To refuse by name, duplicates are reported', () => {
    const plan = planFinishMergeEmail(template, table, { subject: 'Hi' });
    expect(plan.ok).toBe(false);
    expect(plan.messages.map((message) => message.position)).toEqual([1, 2, 5]);
    expect(plan.refused).toEqual([
      { index: 2, position: 3, reasons: ['missing-to'] },
      { index: 3, position: 4, reasons: ['invalid-to'] },
    ]);
    expect(plan.duplicateRecipients).toEqual([{ to: 'jan@example.sk', positions: [1, 5] }]);
  });
  test('explicit To field, attachment and plain formats plan placement', () => {
    const attachment = planFinishMergeEmail(template, table, {
      toField: 'email',
      subject: 'Hi',
      format: 'attachment',
      range: { mode: 'current', position: 1 },
    });
    expect(attachment.messages[0]?.bodyPlacement).toBe('attachment');
    expect(attachment.messages[0]?.format).toBe('attachment');
    const plain = planFinishMergeEmail(template, table, {
      subject: 'Hi',
      format: 'plain',
      range: { mode: 'current', position: 2 },
    });
    expect(plain.messages[0]?.bodyPlacement).toBe('inline');
    expect(plain.messages[0]?.body).toBe('Dear Eva, greetings from Košice.');
  });
  test('unknown To field, empty subject and no email field refuse by name', () => {
    const unknown = planFinishMergeEmail(template, table, { toField: 'Fax', subject: 'Hi' });
    expect(unknown.ok).toBe(false);
    expect(unknown.issues).toEqual(['unknown-to-field:Fax']);
    expect(unknown.messages).toEqual([]);
    const noSubject = planFinishMergeEmail(template, table, {
      range: { mode: 'current', position: 1 },
    });
    expect(noSubject.ok).toBe(false);
    expect(noSubject.issues).toEqual(['empty-subject']);
    expect(noSubject.messages).toHaveLength(1);
    const noEmail = planFinishMergeEmail(
      template,
      parseRecipientText('FirstName,City\nJán,Bratislava'),
      { subject: 'Hi' },
    );
    expect(noEmail.issues).toEqual(['no-email-field']);
  });
  test('catalogue names modes, formats and status-only transport', () => {
    expect(finishMergeCatalogue()).toEqual({
      printRangeModes: ['all', 'current', 'from-to', 'custom'],
      emailFormats: ['html', 'attachment', 'plain'],
      dispatch: 'planned',
      statusOnly: ['print-transport', 'mail-transport'],
    });
  });
});

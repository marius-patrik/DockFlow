import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  evaluateRuleCondition,
  listMailingRules,
  MAILING_RULES,
  parseRuleCondition,
  runMailingRules,
  validateMailingRules,
} from '../../../packages/client/src/lib/document/mailings-rules';

const table = parseRecipientText(
  [
    'FirstName,LastName,City,Amount',
    'Ján,Novák,Bratislava,10',
    'Eva,Horváthová,Košice,3',
    'Peter,Kováč,Bratislava,25',
    'Anna,Szabó,Žilina,7',
  ].join('\n'),
);

describe('document mailings rules', () => {
  test('catalogue covers all nine Word rules', () => {
    expect(MAILING_RULES.map((r) => r.kind)).toEqual([
      'ask',
      'fill-in',
      'if-then-else',
      'merge-record',
      'merge-sequence',
      'next-record',
      'next-record-if',
      'set-bookmark',
      'skip-record-if',
    ]);
  });

  test('conditions: operators, numeric compare, folded text', () => {
    const record = table.records[0] as Record<string, string>;
    const check = (text: string) =>
      evaluateRuleCondition(
        parseRuleCondition(text) as NonNullable<ReturnType<typeof parseRuleCondition>>,
        record,
      );
    expect(check('City=bratislava')).toBe(true);
    expect(check('City<>Košice')).toBe(true);
    expect(check('Amount>9')).toBe(true); // numeric, not lexical
    expect(check('Amount<=10')).toBe(true);
    expect(check('City contains tisla')).toBe(true);
    expect(check('City not-blank')).toBe(true);
    expect(check('Missing blank')).toBe(true);
    expect(parseRuleCondition('City')).toBeNull();
    expect(parseRuleCondition('City blank extra')).toBeNull();
  });

  test('next record consumes records within one document (labels)', () => {
    const result = runMailingRules('«FirstName»|{{NextRecord}}«FirstName»', table);
    expect(result.documents.map((d) => d.text)).toEqual(['Ján|Eva', 'Peter|Anna']);
    expect(result.documents.map((d) => d.index)).toEqual([0, 2]);
  });

  test('next record if advances only when the condition holds', () => {
    const result = runMailingRules(
      '«FirstName»{{NextRecordIf City=Bratislava}}->«FirstName»',
      table,
    );
    // Ján (Bratislava) advances to Eva; Peter (Bratislava) advances to Anna.
    expect(result.documents.map((d) => d.text)).toEqual(['Ján->Eva', 'Peter->Anna']);
  });

  test('merge record keeps source gaps, sequence counts produced docs', () => {
    const excluded = { ...table, included: [true, false, true, true] };
    const result = runMailingRules(
      '{{SkipIf City=Žilina}}#{{MergeRecord}}/{{MergeSequence}} «FirstName»',
      excluded,
    );
    expect(result.documents.map((d) => d.text)).toEqual(['#1/1 Ján', '#3/2 Peter']);
    expect(result.skipped).toEqual([3]);
  });

  test('ask once + set/ref bookmarks persist across documents', () => {
    const result = runMailingRules(
      '{{Ask Event "Event?" "Gala" once}}{{Set Who "«FirstName» «LastName»"}}' +
        '{{Ref Who}} @ {{Ref Event}}',
      table,
      { answers: Object.fromEntries([['Event', 'Ball']]) },
    );
    expect(result.documents[0]?.text).toBe('Ján Novák @ Ball');
    expect(result.documents[3]?.text).toBe('Anna Szabó @ Ball');
    expect(result.prompts).toHaveLength(1);
    expect(result.prompts[0]).toMatchObject({ kind: 'ask', source: 'answer', answer: 'Ball' });
    expect(result.bookmarks.Who).toBe('Anna Szabó');
  });

  test('ask without once prompts per document; fill-in defaults and missing', () => {
    const asked = runMailingRules('{{Ask Note "Note?"}}«FirstName»:{{Ref Note}}', table, {
      answers: (prompt) => (prompt === 'Note?' ? 'hi' : undefined),
    });
    expect(asked.prompts).toHaveLength(4);
    expect(asked.documents[1]?.text).toBe('Eva:hi');

    const filled = runMailingRules('{{FillIn "Seat?" "any"}}/{{FillIn "Meal?"}}', table);
    expect(filled.documents[0]?.text).toBe('any/');
    expect(filled.prompts[0]).toMatchObject({ source: 'default', answer: 'any' });
    expect(filled.issues.some((i) => i.code === 'missing-answer')).toBe(true);
  });

  test('if-then-else with operators and nested fields', () => {
    const result = runMailingRules(
      '«FirstName» {{#if Amount>=10}}big «City»{{else}}small{{/if}}',
      table,
    );
    expect(result.documents.map((d) => d.text)).toEqual([
      'Ján big Bratislava',
      'Eva small',
      'Peter big Bratislava',
      'Anna small',
    ]);
  });

  test('next record past the end is a named issue, fields render empty', () => {
    const result = runMailingRules('«FirstName»{{NextRecord}}«FirstName»', {
      ...table,
      included: [true, false, false, false],
    });
    expect(result.documents.map((d) => d.text)).toEqual(['Ján']);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: 'next-record-exhausted' }),
    );
  });

  test('unknown field/bookmark and malformed rules are named, not silent', () => {
    const result = runMailingRules('«Nope» {{Ref Ghost}} {{Frobnicate x}}', table);
    const codes = result.issues.map((i) => i.code);
    expect(codes).toContain('unknown-field');
    expect(codes).toContain('unknown-bookmark');
    expect(codes).toContain('malformed-rule');
    expect(validateMailingRules('«Nope» {{Ref Ghost}} {{SkipIf City}}', table.fields)).toEqual([
      { code: 'unknown-field', detail: 'Nope' },
      { code: 'unknown-bookmark', detail: 'Ghost' },
      { code: 'malformed-rule', detail: 'SkipIf City' },
    ]);
    expect(validateMailingRules('{{Ask A "p"}}{{Ref A}} «City»', table.fields)).toEqual([]);
  });

  test('listMailingRules enumerates tokens in order', () => {
    const rules = listMailingRules('{{Ask A "p" once}}«City»{{NextRecord}}{{MergeSequence}}');
    expect(rules.map((r) => r.kind)).toEqual(['ask', 'field', 'next-record', 'merge-sequence']);
    expect(rules[0]).toMatchObject({ bookmark: 'A', prompt: 'p', once: true });
  });
});

import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  collectMergePrompts,
  runMergeWithRules,
} from '../../../packages/client/src/lib/document/mailings-rules';

const table = parseRecipientText(
  'FirstName,City\nJán,Bratislava\nEva,Košice\nPeter,Bratislava\nAnna,Žilina',
);

describe('document mailings rules', () => {
  test('collects ask and fill-in prompts once each', () => {
    const prompts = collectMergePrompts(
      '{{Ask Event "Which event?" default="Gala"}}{{FillIn "Seat" default="A1"}} {{Ask Event "Which event?"}}',
    );
    expect(prompts).toEqual([
      { kind: 'ask', bookmark: 'Event', prompt: 'Which event?', defaultValue: 'Gala' },
      { kind: 'fill-in', bookmark: null, prompt: 'Seat', defaultValue: 'A1' },
    ]);
  });

  test('ask answers once, fill-in answers per document, defaults fill gaps', () => {
    const result = runMergeWithRules(
      '{{Ask Event "Which event?" default="Gala"}}«FirstName» at {{Ref Event}}, seat {{FillIn "Seat" default="A1"}}',
      table,
      { answers: { Event: 'Ball' }, fillIns: { Seat: ['1', '2'] } },
    );
    expect(result.documents.map((d) => d.text)).toEqual([
      'Ján at Ball, seat 1',
      'Eva at Ball, seat 2',
      'Peter at Ball, seat A1',
      'Anna at Ball, seat A1',
    ]);
    expect(result.bookmarks).toEqual({ Event: 'Ball' });
    expect(result.unanswered).toEqual([]);
  });

  test('unanswered prompts are named and render empty', () => {
    const result = runMergeWithRules('{{Ask Code "Code?"}}[{{Ref Code}}] {{FillIn "Note"}}', table);
    expect(result.documents[0]?.text).toBe('[] ');
    expect(result.unanswered).toEqual(['Code?', 'Note']);
  });

  test('set bookmark renders fields and persists across documents', () => {
    const result = runMergeWithRules(
      '{{#if City=Bratislava}}{{Set Home "«City»"}}{{/if}}«FirstName» home={{Ref Home}}',
      table,
    );
    // Set inside a dropped If branch has no effect (Eva, Anna keep prior value).
    expect(result.documents.map((d) => d.text)).toEqual([
      'Ján home=Bratislava',
      'Eva home=Bratislava',
      'Peter home=Bratislava',
      'Anna home=Bratislava',
    ]);
    const equals = runMergeWithRules('{{Set Town=«City»}}{{Ref Town}}', table);
    expect(equals.documents[1]?.text).toBe('Košice');
  });

  test('merge sequence counts produced documents, merge record counts included', () => {
    const result = runMergeWithRules(
      '{{SkipIf City=Košice}}seq {{MergeSequence}} rec {{MergeRecord}} «FirstName»',
      table,
    );
    expect(result.documents.map((d) => d.text)).toEqual([
      'seq 1 rec 1 Ján',
      'seq 2 rec 3 Peter',
      'seq 3 rec 4 Anna',
    ]);
    expect(result.skipped).toEqual([1]);
  });

  test('next record consumes records into one document (labels)', () => {
    const result = runMergeWithRules('«FirstName» | {{Next}}«FirstName»', table);
    expect(result.documents.map((d) => d.text)).toEqual(['Ján | Eva', 'Peter | Anna']);
    expect(result.documents.map((d) => d.index)).toEqual([0, 2]);
  });

  test('next past the last record renders blank', () => {
    const odd = parseRecipientText('FirstName\nA\nB\nC');
    const result = runMergeWithRules('«FirstName» | {{NextRecord}}«FirstName»', odd);
    expect(result.documents.map((d) => d.text)).toEqual(['A | B', 'C | ']);
  });

  test('next-if advances only when the comparison holds', () => {
    const result = runMergeWithRules('«FirstName»{{NextIf City=Bratislava}} + «FirstName»', table);
    // Ján (Bratislava) pulls Eva into his document; Eva is consumed,
    // Peter (Bratislava) pulls Anna.
    expect(result.documents.map((d) => d.text)).toEqual(['Ján + Eva', 'Peter + Anna']);
    const never = runMergeWithRules('«FirstName»{{NextIf City=Praha}} + «FirstName»', table);
    expect(never.documents).toHaveLength(4);
    expect(never.documents[0]?.text).toBe('Ján + Ján');
  });

  test('excluded records are never consumed by next', () => {
    const partial = { ...table, included: [true, false, true, true] };
    const result = runMergeWithRules('«FirstName» | {{Next}}«FirstName»', partial);
    expect(result.documents.map((d) => d.text)).toEqual(['Ján | Peter', 'Anna | ']);
  });
});

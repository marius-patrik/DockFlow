import { describe, expect, test } from 'bun:test';
import { parseRecipientText } from '../../../packages/client/src/lib/document/mailings';
import {
  createMergeDataSourceLink,
  dataSourceLinkCatalogue,
  normalizeMergeDataSourceLink,
  parseMergeDataSourceLink,
  recipientTableFingerprint,
  relinkMergeDataSource,
  removeMergeData,
  reopenMergeDocument,
  serializeMergeDataSourceLink,
} from '../../../packages/client/src/lib/document/mailings-data-source';

const table = parseRecipientText(
  'FirstName,LastName,City,Email\nJán,Novák,Bratislava,jan@example.sk\nEva,Horváthová,Košice,eva@example.sk',
);

describe('document mailings data-source link', () => {
  test('existing-list link saves source, mapping, counts, fingerprint; no snapshot by default', () => {
    const { link, issues } = createMergeDataSourceLink({
      mergeKind: 'letters',
      sourceKind: 'existing-list',
      fileName: 'recipients.csv',
      table,
      linkedAt: '2026-12-30T09:00:00.000Z',
    });
    expect(issues).toEqual([]);
    expect(link).toMatchObject({
      version: 1,
      mergeKind: 'letters',
      format: 'csv',
      route: 'parse-text',
      fileName: 'recipients.csv',
      recordCount: 2,
      includedCount: 2,
      promptOnOpen: true,
      savedTable: null,
    });
    expect(link?.mapping.City).toBe('City');
    expect(link?.fingerprint).toBe(recipientTableFingerprint(table));
  });

  test('typed list embeds recipients and opens silently; normal/refused/empty refuse by name', () => {
    const typed = createMergeDataSourceLink({ sourceKind: 'new-list', table });
    expect(typed.link?.promptOnOpen).toBe(false);
    expect(typed.link?.savedTable?.records).toHaveLength(2);
    expect(reopenMergeDocument(typed.link)).toMatchObject({
      prompt: false,
      promptKind: 'none',
      actions: ['connect-source'],
    });
    expect(
      createMergeDataSourceLink({ mergeKind: 'normal', sourceKind: 'new-list', table }),
    ).toEqual({ link: null, issues: ['normal-document-has-no-data-source'] });
    expect(
      createMergeDataSourceLink({
        sourceKind: 'existing-list',
        fileName: 'recipients.xyz',
        table,
      }).issues,
    ).toEqual(['refused-source:unknown:recipients.xyz']);
    expect(createMergeDataSourceLink({ sourceKind: 'new-list' }).issues).toEqual([
      'empty-recipient-table',
    ]);
  });

  test('unknown mapping targets are named and cleared, valid ones kept', () => {
    const { link, issues } = createMergeDataSourceLink({
      sourceKind: 'contacts',
      table,
      mapping: { City: 'Nope', Email: 'Email' },
    });
    expect(issues).toEqual(['unknown-mapping-field:City=Nope']);
    expect(link?.mapping.City).toBeNull();
    expect(link?.mapping.Email).toBe('Email');
  });

  test('serialise/parse round-trips; junk normalises to null', () => {
    const { link } = createMergeDataSourceLink({
      sourceKind: 'existing-list',
      fileName: 'people.xlsx',
      table,
      embedTable: true,
    });
    expect(link?.route).toBe('server-convert');
    const parsed = parseMergeDataSourceLink(serializeMergeDataSourceLink(link!));
    expect(parsed.issues).toEqual([]);
    expect(parsed.link).toEqual(link);
    expect(parseMergeDataSourceLink('{nope').issues).toEqual(['invalid-link-json']);
    expect(normalizeMergeDataSourceLink(null)).toBeNull();
    expect(normalizeMergeDataSourceLink({ mergeKind: 'normal', fields: ['City'] })).toBeNull();
    expect(
      normalizeMergeDataSourceLink({
        mergeKind: 'labels',
        sourceKind: 'existing-list',
        fileName: 'a.csv',
        fields: ['City', 'City'],
        recordCount: 99999,
        mapping: { City: 'Gone' },
        extra: 'dropped',
      }),
    ).toMatchObject({ fields: ['City'], recordCount: 5000, mapping: { City: null } });
  });

  test('reopen prompts: run-query, missing source, changed source; no link opens normally', () => {
    const { link } = createMergeDataSourceLink({
      sourceKind: 'existing-list',
      fileName: 'recipients.csv',
      table,
    });
    expect(reopenMergeDocument(link)).toMatchObject({
      prompt: true,
      promptKind: 'run-query',
      actions: ['connect-source', 'open-without-data', 'remove-merge-data'],
    });
    expect(reopenMergeDocument(link, { sourceAvailable: false })).toMatchObject({
      promptKind: 'source-missing',
      actions: ['locate-source', 'open-without-data', 'remove-merge-data'],
      hasSavedRecipients: false,
    });
    const changed = parseRecipientText('FirstName,LastName,Town\nJán,Novák,Žilina');
    const decision = reopenMergeDocument(link, { currentTable: changed });
    expect(decision.promptKind).toBe('source-changed');
    expect(decision.sourceChanged).toBe(true);
    expect(decision.missingFields).toEqual(['City', 'Email']);
    expect(reopenMergeDocument(link, { currentTable: table }).promptKind).toBe('run-query');
    expect(reopenMergeDocument(null)).toMatchObject({ prompt: false, actions: [] });
  });

  test('relink preserves surviving mappings and reports dropped/added/removed fields', () => {
    const { link } = createMergeDataSourceLink({
      sourceKind: 'existing-list',
      fileName: 'old.csv',
      table,
      mapping: { City: 'City', Email: 'Email' },
    });
    const next = parseRecipientText('FirstName,LastName,Mesto,Phone\nJán,Novák,Bratislava,123');
    const relinked = relinkMergeDataSource(link, { fileName: 'new.csv', table: next });
    expect(relinked.link?.fileName).toBe('new.csv');
    expect(relinked.link?.mapping.City).toBe('Mesto');
    expect(relinked.droppedMapping).toContain('Email');
    expect(relinked.addedFields).toEqual(['Mesto', 'Phone']);
    expect(relinked.removedFields).toEqual(['City', 'Email']);
    expect(relinkMergeDataSource(null, { table: next }).issues).toEqual(['unusable-merge-link']);
  });

  test('remove merge data returns a normal document retaining placeholders', () => {
    const { link } = createMergeDataSourceLink({ sourceKind: 'new-list', table });
    const removed = removeMergeData(
      link,
      'Dear «FirstName» {{City}} «FirstName» {{#if City=x}}y{{/if}}',
    );
    expect(removed).toMatchObject({
      link: null,
      mergeKind: 'normal',
      removedSource: { sourceKind: 'new-list', fileName: '', recordCount: 2 },
      retainedMergeFields: ['FirstName', 'City'],
    });
    expect(removeMergeData(null).removedSource).toBeNull();
    expect(dataSourceLinkCatalogue().promptKinds).toContain('source-missing');
  });

  test('fingerprint is stable and inclusion-sensitive', () => {
    expect(recipientTableFingerprint(table)).toBe(recipientTableFingerprint({ ...table }));
    const excluded = { ...table, included: [true, false] };
    expect(recipientTableFingerprint(excluded)).not.toBe(recipientTableFingerprint(table));
  });
});

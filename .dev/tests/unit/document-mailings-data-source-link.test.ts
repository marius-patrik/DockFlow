import { describe, expect, test } from 'bun:test';
import type { RecipientTable } from '../../../packages/client/src/lib/document/mailings';
import {
  assessReopen,
  createDataSourceLink,
  fieldDrift,
  fingerprintTable,
  mergeFieldsInTemplate,
  normalizeDataSourceLink,
  parseDataSourceLink,
  refreshDataSourceLink,
  relinkDataSource,
  removeMergeData,
  serializeDataSourceLink,
} from '../../../packages/client/src/lib/document/mailings-data-source-link';

const NOW = '2026-12-30T11:00:00.000Z';
const table: RecipientTable = {
  fields: ['FirstName', 'LastName', 'City'],
  records: [
    { FirstName: 'Eva', LastName: 'Horváthová', City: 'Košice' },
    { FirstName: 'Ján', LastName: 'Novák', City: 'Bratislava' },
  ],
  included: [true, false],
};

const linked = () =>
  createDataSourceLink({ sourceKind: 'existing-list', locator: 'people.csv', now: NOW }, table)
    .link as NonNullable<ReturnType<typeof createDataSourceLink>['link']>;

describe('document mailings data-source link', () => {
  test('creates a saved link with snapshot, mapping, and fingerprint', () => {
    const { link, issues } = createDataSourceLink(
      { sourceKind: 'existing-list', locator: ' people.csv ', delimiter: ',', now: NOW },
      table,
    );
    expect(issues).toEqual([]);
    expect(link).toMatchObject({
      version: 1,
      sourceKind: 'existing-list',
      locator: 'people.csv',
      fields: ['FirstName', 'LastName', 'City'],
      recordCount: 2,
      promptOnOpen: true,
      linkedAt: NOW,
      lastRefreshedAt: NOW,
    });
    expect(link?.fieldMapping.FirstName).toBe('FirstName');
    expect(link?.fingerprint).toBe(fingerprintTable(table));
  });

  test('refuses links without a locator or fields, by name', () => {
    expect(createDataSourceLink({ sourceKind: 'server', now: NOW }, table).issues).toEqual([
      'missing-locator',
    ]);
    expect(
      createDataSourceLink(
        { sourceKind: 'contacts', now: NOW },
        { fields: [], records: [], included: [] },
      ).issues,
    ).toEqual(['no-fields']);
  });

  test('fingerprint is stable and changes with content or inclusion', () => {
    expect(fingerprintTable(table)).toBe(fingerprintTable(structuredClone(table)));
    const edited = structuredClone(table);
    (edited.records[0] as Record<string, string>).City = 'Prešov';
    expect(fingerprintTable(edited)).not.toBe(fingerprintTable(table));
    const toggled = structuredClone(table);
    toggled.included = [true, true];
    expect(fingerprintTable(toggled)).not.toBe(fingerprintTable(table));
  });

  test('serialize/parse round-trips and junk parses to null', () => {
    const link = linked();
    expect(parseDataSourceLink(serializeDataSourceLink(link))).toEqual(link);
    expect(parseDataSourceLink('not json')).toBeNull();
    expect(normalizeDataSourceLink({ version: 2 })).toBeNull();
    expect(normalizeDataSourceLink(null)).toBeNull();
    const repaired = normalizeDataSourceLink({
      version: 1,
      sourceKind: 'contacts',
      fields: ['FirstName', 'FirstName', 42],
      recordCount: -3,
    });
    expect(repaired?.fields).toEqual(['FirstName']);
    expect(repaired?.recordCount).toBe(0);
    expect(repaired?.promptOnOpen).toBe(true);
  });

  test('reopen prompts, loads silently, or asks to locate-or-remove', () => {
    const link = linked();
    expect(assessReopen(null, { available: true }).action).toBe('none');
    expect(assessReopen(link, { available: false })).toMatchObject({
      action: 'locate-or-remove',
      reasons: ['source-unavailable:people.csv'],
    });
    expect(assessReopen(link, { available: true, table })).toMatchObject({
      action: 'prompt',
      reasons: ['prompt-on-open-enabled'],
    });
    const quiet = { ...link, promptOnOpen: false };
    expect(assessReopen(quiet, { available: true, table })).toMatchObject({
      action: 'load-silently',
      reasons: ['source-unchanged'],
    });
    const changed = structuredClone(table);
    (changed.records[1] as Record<string, string>).City = 'Žilina';
    expect(assessReopen(quiet, { available: true, table: changed })).toMatchObject({
      action: 'prompt',
      reasons: ['source-content-changed'],
    });
  });

  test('drift names added/removed fields and broken mappings', () => {
    const link = linked();
    const drifted: RecipientTable = {
      fields: ['FirstName', 'Town', 'Email'],
      records: [{ FirstName: 'Eva', Town: 'Košice', Email: 'eva@example.sk' }],
      included: [true],
    };
    const drift = fieldDrift(link, drifted);
    expect(drift.addedFields).toEqual(['Town', 'Email']);
    expect(drift.removedFields).toEqual(['LastName', 'City']);
    expect(drift.brokenMappings).toEqual(['LastName', 'City']);
    expect(drift.recordCountDelta).toBe(-1);
    expect(drift.contentChanged).toBe(true);
  });

  test('refresh re-snapshots and clears broken mappings by name', () => {
    const link = linked();
    const drifted: RecipientTable = {
      fields: ['FirstName', 'Town'],
      records: [{ FirstName: 'Eva', Town: 'Košice' }],
      included: [true],
    };
    const { link: refreshed, issues } = refreshDataSourceLink(
      link,
      drifted,
      '2026-12-31T09:00:00.000Z',
    );
    expect(issues).toEqual(['broken-field-mapping:LastName', 'broken-field-mapping:City']);
    expect(refreshed?.fields).toEqual(['FirstName', 'Town']);
    expect(refreshed?.fieldMapping.City).toBeNull();
    expect(refreshed?.recordCount).toBe(1);
    expect(refreshed?.lastRefreshedAt).toBe('2026-12-31T09:00:00.000Z');
    expect(refreshed?.linkedAt).toBe(NOW);
  });

  test('relink points at the new locator and keeps the prompt policy', () => {
    const link = { ...linked(), promptOnOpen: false };
    const { link: relinked, issues } = relinkDataSource(
      link,
      'moved/people.csv',
      table,
      '2026-12-31T09:00:00.000Z',
    );
    expect(issues).toEqual([]);
    expect(relinked?.locator).toBe('moved/people.csv');
    expect(relinked?.promptOnOpen).toBe(false);
    expect(relinkDataSource(link, '  ', table, NOW).issues).toEqual(['missing-locator']);
  });

  test('remove merge data detaches the link and strips fields and rules', () => {
    const template =
      'Dear «FirstName» {{LastName}}, {{#if City=Košice}}nearby{{else}}far{{/if}} {{SkipIf City=}}«AddressBlock»';
    expect(mergeFieldsInTemplate(template)).toEqual([
      'FirstName',
      'LastName',
      '#if City=Košice',
      'else',
      '/if',
      'SkipIf City=',
      'AddressBlock',
    ]);
    const removed = removeMergeData(template);
    expect(removed).toMatchObject({ link: null, kind: 'normal' });
    expect(removed.text).toBe('Dear  , nearby ');
    expect(removed.removedFields).toEqual([
      'FirstName',
      'LastName',
      'SkipIf City=',
      'AddressBlock',
    ]);
    expect(removeMergeData('Hi «FirstName»', { replacement: 'field-name' }).text).toBe(
      'Hi FirstName',
    );
  });
});

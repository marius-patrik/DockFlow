import { describe, expect, test } from 'bun:test';
import {
  addressBlock,
  greetingLine,
  matchFields,
} from '../../../packages/client/src/lib/document/mailings';
import {
  addressBlockCatalogue,
  formatAddressBlock,
  formatGreetingLine,
  normalizeAddressBlockOptions,
  normalizeGreetingLineOptions,
} from '../../../packages/client/src/lib/document/mailings-address-block';

const record = {
  Title: 'Ing.',
  FirstName: 'Ján',
  LastName: 'Novák',
  Company: 'Acme s.r.o.',
  Address1: 'Hlavná 1',
  Address2: '',
  City: 'Bratislava',
  State: '',
  PostalCode: '811 01',
  Country: 'Slovensko',
};

describe('document mailings address block options', () => {
  test('defaults match the base address block and greeting line', () => {
    const mapping = matchFields(Object.keys(record));
    expect(formatAddressBlock(record)).toBe(addressBlock(record, mapping));
    expect(formatAddressBlock(record)).toBe(
      'Ing. Ján Novák\nAcme s.r.o.\nHlavná 1\n811 01 Bratislava',
    );
    expect(formatGreetingLine(record)).toBe(greetingLine(record, mapping));
    expect(formatGreetingLine(record)).toBe('Dear Ing. Novák,');
  });

  test('name formats, company toggle and middle/suffix parts', () => {
    expect(formatAddressBlock(record, null, { nameFormat: 'first-last' })).toContain('Ján Novák\n');
    expect(formatAddressBlock(record, null, { nameFormat: 'last-first' })).toContain(
      'Novák, Ján\n',
    );
    expect(formatAddressBlock(record, null, { nameFormat: 'title-last' })).toContain(
      'Ing. Novák\n',
    );
    expect(formatAddressBlock(record, null, { nameFormat: 'none', company: false })).toBe(
      'Hlavná 1\n811 01 Bratislava',
    );
    const full = { ...record, MiddleName: 'Peter', Suffix: 'PhD' };
    const mapping = {
      ...matchFields(Object.keys(full)),
      MiddleName: 'MiddleName',
      Suffix: 'Suffix',
    };
    expect(formatAddressBlock(full, mapping)).toContain('Ing. Ján Peter Novák PhD\n');
  });

  test('city-line order and country modes', () => {
    const us = { ...record, City: 'Springfield', State: 'IL', PostalCode: '62701', Country: 'USA' };
    expect(formatAddressBlock(us, null, { cityLine: 'city-state-postal' })).toContain(
      'Springfield, IL 62701',
    );
    expect(formatAddressBlock(record, null, { country: 'always' })).toEndWith('\nSlovensko');
    expect(
      formatAddressBlock(record, null, { country: 'if-different', homeCountry: 'slovensko' }),
    ).toEndWith('811 01 Bratislava');
    expect(
      formatAddressBlock(record, null, { country: 'if-different', homeCountry: 'Česko' }),
    ).toEndWith('\nSlovensko');
    expect(formatAddressBlock(record, null, { country: 'if-different' })).toEndWith('\nSlovensko');
  });

  test('greeting formats and invalid-name fallback', () => {
    expect(formatGreetingLine(record, null, { format: 'dear-first' })).toBe('Dear Ján,');
    expect(formatGreetingLine(record, null, { format: 'hello-first-last' })).toBe(
      'Hello Ján Novák,',
    );
    expect(formatGreetingLine(record, null, { format: 'dear-title-first-last' })).toBe(
      'Dear Ing. Ján Novák,',
    );
    expect(formatGreetingLine({ FirstName: 'Eva' })).toBe('Dear Sir or Madam,');
    expect(
      formatGreetingLine({ LastName: 'Horváthová' }, null, {
        format: 'dear-first',
        invalidFallback: 'To Whom It May Concern,',
      }),
    ).toBe('To Whom It May Concern,');
  });

  test('junk-tolerant options, records and aliased fields', () => {
    expect(normalizeAddressBlockOptions('nope')).toEqual({
      nameFormat: 'title-first-last',
      company: true,
      country: 'never',
      homeCountry: '',
      cityLine: 'postal-city',
    });
    expect(normalizeGreetingLineOptions({ format: 'bogus', invalidFallback: '  ' })).toEqual({
      format: 'dear-title-last',
      invalidFallback: 'Dear Sir or Madam,',
    });
    expect(formatAddressBlock(null)).toBe('');
    expect(formatGreetingLine(undefined)).toBe('Dear Sir or Madam,');
    const aliased = { Meno: '  Ján\n', Priezvisko: 'Novák', Mesto: 'Košice', PSC: '040 01' };
    expect(formatAddressBlock(aliased)).toBe('Ján Novák\n040 01 Košice');
    expect(addressBlockCatalogue().defaults.greetingLine.format).toBe('dear-title-last');
  });
});

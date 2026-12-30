import { describe, expect, test } from 'bun:test';
import {
  applyRecipientFixes,
  checkEmailAddress,
  checkPostalCode,
  countryCodeFor,
  recipientFixPlan,
  validateRecipientsDeep,
} from '../../../packages/client/src/lib/document/mailings-validate';

const fields = ['FirstName', 'LastName', 'Address1', 'City', 'PostalCode', 'Country', 'Email'];
const table = {
  fields,
  records: [
    {
      FirstName: 'Ján',
      LastName: 'Novák',
      Address1: 'Hlavná 1',
      City: 'Bratislava',
      PostalCode: '81101',
      Country: 'Slovensko',
      Email: 'Jan@Example.SK',
    },
    {
      FirstName: '',
      LastName: '',
      Address1: '',
      City: '',
      PostalCode: '1234',
      Country: 'CZ',
      Email: 'eva@gmial.com',
    },
    {
      FirstName: 'Eva',
      LastName: 'Horváthová',
      Address1: 'Námestie 2',
      City: 'Košice',
      PostalCode: '040 01',
      Country: 'SK',
      Email: 'jan@example.sk',
    },
    {
      FirstName: 'Excluded',
      LastName: 'Person',
      Address1: '',
      City: '',
      PostalCode: 'nope',
      Country: 'Atlantis',
      Email: 'not-an-email',
    },
  ],
  included: [true, true, true, false],
};

describe('document mailings recipient validation depth', () => {
  test('country names and codes resolve, unknown countries do not', () => {
    expect(countryCodeFor('Slovensko')).toBe('SK');
    expect(countryCodeFor('Česká republika')).toBe('CZ');
    expect(countryCodeFor('usa')).toBe('US');
    expect(countryCodeFor('Atlantis')).toBeNull();
    expect(countryCodeFor('  ')).toBeNull();
  });

  test('postal codes are checked and canonicalised per country', () => {
    expect(checkPostalCode('81101', 'SK')).toEqual({
      ok: true,
      normalized: '811 01',
      enforced: true,
    });
    expect(checkPostalCode('500 02', 'CZ').ok).toBe(true);
    expect(checkPostalCode('1234', 'CZ')).toEqual({ ok: false, normalized: null, enforced: true });
    expect(checkPostalCode('123456789', 'US').normalized).toBe('12345-6789');
    expect(checkPostalCode('k1a0b1', 'CA').normalized).toBe('K1A 0B1');
    expect(checkPostalCode('1011ab', 'NL').normalized).toBe('1011 AB');
    expect(checkPostalCode('sw1a1aa', 'GB').normalized).toBe('SW1A 1AA');
    expect(checkPostalCode('anything', 'Atlantis')).toEqual({
      ok: true,
      normalized: 'anything',
      enforced: false,
    });
  });

  test('email check rejects dot/label abuse and suggests typo domains', () => {
    expect(checkEmailAddress('Jan@Example.SK')).toEqual({
      ok: true,
      normalized: 'Jan@example.sk',
      suggestion: null,
    });
    expect(checkEmailAddress('eva@gmial.com').suggestion).toBe('eva@gmail.com');
    expect(checkEmailAddress('.eva@example.sk').ok).toBe(false);
    expect(checkEmailAddress('eva..x@example.sk').ok).toBe(false);
    expect(checkEmailAddress('eva@-example.sk').ok).toBe(false);
    expect(checkEmailAddress('eva@example.s').ok).toBe(false);
    expect(checkEmailAddress('eva@example').ok).toBe(false);
  });

  test('deep report separates blocking errors from warnings, skips excluded', () => {
    const report = validateRecipientsDeep(table, { kind: 'letters' });
    expect(report.checked).toBe(3);
    expect(report.excluded).toBe(1);
    expect(report.ok).toBe(false);
    expect(report.validIndexes).toEqual([0, 2]);
    expect(report.invalidIndexes).toEqual([1]);
    const codes = report.issues.map((issue) => `${issue.index}:${issue.code}:${issue.severity}`);
    expect(codes).toEqual([
      '0:invalid-postal-code:warning',
      '1:missing-name:error',
      '1:missing-address:error',
      '1:missing-city:error',
      '1:invalid-postal-code:error',
      '1:invalid-email:warning',
      '2:duplicate-email:warning',
    ]);
    expect(report.issues[0]?.suggestion).toBe('811 01');
    expect(report.issues.find((issue) => issue.code === 'duplicate-email')?.duplicateOf).toBe(0);
  });

  test('email merges require an address; postal kinds require city and code', () => {
    const sparse = {
      fields,
      records: [
        {
          FirstName: 'A',
          LastName: 'B',
          Address1: 'Street 1',
          City: '',
          PostalCode: '',
          Country: '',
          Email: '',
        },
      ],
    };
    expect(
      validateRecipientsDeep(sparse, { kind: 'email' }).issues.map((issue) => issue.code),
    ).toEqual(['missing-email']);
    expect(
      validateRecipientsDeep(sparse, { kind: 'labels' }).issues.map((issue) => issue.code),
    ).toEqual(['missing-city', 'missing-postal-code']);
    expect(validateRecipientsDeep(sparse, { kind: 'normal' }).ok).toBe(true);
  });

  test('cell hygiene flags control characters and overlong values', () => {
    const dirty = {
      fields: ['LastName', 'Note'],
      records: [{ LastName: 'Novák\u0007', Note: 'x'.repeat(30) }],
    };
    const report = validateRecipientsDeep(dirty, { kind: 'normal', maxValueLength: 20 });
    expect(report.issues.map((issue) => issue.code)).toEqual([
      'control-characters',
      'overlong-value',
    ]);
    expect(report.ok).toBe(true);
  });

  test('fix plan only tidies values, applies without mutating the input', () => {
    const messy = {
      fields,
      records: [
        {
          FirstName: '  Ján   Peter ',
          LastName: 'Novák',
          Address1: 'Hlavná 1',
          City: 'Bratislava',
          PostalCode: '81101',
          Country: 'Slovensko',
          Email: 'Jan@Example.SK',
        },
      ],
    };
    const plan = recipientFixPlan(messy);
    expect(plan).toEqual([
      {
        index: 0,
        field: 'FirstName',
        from: '  Ján   Peter ',
        to: 'Ján Peter',
        reason: 'whitespace',
      },
      { index: 0, field: 'PostalCode', from: '81101', to: '811 01', reason: 'postal-format' },
      { index: 0, field: 'Country', from: 'Slovensko', to: 'SK', reason: 'country-code' },
      {
        index: 0,
        field: 'Email',
        from: 'Jan@Example.SK',
        to: 'Jan@example.sk',
        reason: 'email-domain-case',
      },
    ]);
    const fixed = applyRecipientFixes(messy, plan);
    expect(fixed.records[0]?.PostalCode).toBe('811 01');
    expect(messy.records[0]?.PostalCode).toBe('81101');
    expect(validateRecipientsDeep(fixed, { kind: 'letters' }).issues).toEqual([]);
    // A stale fix (value changed since planning) is skipped, not forced.
    const stale = applyRecipientFixes(fixed, plan);
    expect(stale.records[0]?.FirstName).toBe('Ján Peter');
  });

  test('junk input normalises to an empty, passing report', () => {
    expect(validateRecipientsDeep(null)).toEqual({
      issues: [],
      checked: 0,
      excluded: 0,
      errors: 0,
      warnings: 0,
      validIndexes: [],
      invalidIndexes: [],
      ok: true,
    });
    expect(recipientFixPlan('junk')).toEqual([]);
  });
});

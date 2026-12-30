/**
 * Document §8 Mailings recipient-validation depth engine.
 *
 * The base `validateRecipients` in `mailings.ts` only names a missing
 * name/address and a malformed email. This engine is the deeper
 * "Validate Addresses" pass Word runs before Finish & Merge: it checks
 * the parts a real postal/email merge actually fails on — a city or
 * postal code that is absent, a postal code that does not fit the
 * recipient's country, an email merge with no (or a duplicated, or a
 * typo'd-domain) address, and cell values carrying control characters
 * or runaway length — and it separates what is merely untidy from what
 * blocks the merge. Every issue is named, severity-tagged and, where a
 * mechanical correction exists, carries the exact suggested value.
 *
 * `recipientFixPlan` / `applyRecipientFixes` close the loop: only
 * value-preserving tidy-ups are planned (trim/collapse whitespace,
 * postal-code spacing/case, email domain case, country name → code),
 * never an invented name, address or email. Applying a plan returns a
 * new table; the input is not mutated and excluded recipients are
 * neither checked nor fixed.
 *
 * Pure and junk-tolerant: unknown input is normalised through
 * `normalizeRecipientTable`, unknown countries are reported by name
 * rather than guessed, and a postal pattern is only enforced for a
 * country this engine actually knows.
 */
import {
  type MergeKind,
  matchFields,
  normalizeRecipientTable,
  type RecipientTable,
} from './mailings';

export type RecipientIssueCode =
  | 'missing-name'
  | 'missing-address'
  | 'missing-city'
  | 'missing-postal-code'
  | 'invalid-postal-code'
  | 'unknown-country'
  | 'missing-email'
  | 'invalid-email'
  | 'duplicate-email'
  | 'control-characters'
  | 'overlong-value';

export interface RecipientValidationIssue {
  /** Record index in the table (excluded records never appear). */
  index: number;
  code: RecipientIssueCode;
  /** Canonical field the issue is about, or the raw field for cell issues. */
  field: string;
  severity: 'error' | 'warning';
  /** Mechanical correction, present only when one is safe to offer. */
  suggestion?: string;
  /** For duplicate-email: the earlier included record with this address. */
  duplicateOf?: number;
}

export interface RecipientValidationOptions {
  /** Merge kind being prepared; `email` makes a missing address an error. */
  kind?: MergeKind;
  /** Force the email requirement regardless of kind. */
  requireEmail?: boolean;
  /**
   * Require city + postal code. Defaults on for postal kinds
   * (letters/envelopes/labels/directory), off for email/normal.
   */
  requirePostal?: boolean;
  /** Country assumed when a record has none (name or ISO code). */
  defaultCountry?: string;
  /** Cell length above which a value is flagged. Default 200. */
  maxValueLength?: number;
}

export interface RecipientValidationReport {
  issues: RecipientValidationIssue[];
  checked: number;
  excluded: number;
  errors: number;
  warnings: number;
  /** Included records with no error (warnings allowed). */
  validIndexes: number[];
  /** Included records carrying at least one error. */
  invalidIndexes: number[];
  /** True when no error blocks the merge. */
  ok: boolean;
}

/** Folded country name / alias → ISO 3166-1 alpha-2. */
const COUNTRY_ALIASES: Record<string, string> = {
  cz: 'CZ',
  czechia: 'CZ',
  czechrepublic: 'CZ',
  cesko: 'CZ',
  ceskarepublika: 'CZ',
  sk: 'SK',
  slovakia: 'SK',
  slovensko: 'SK',
  slovensakarepublika: 'SK',
  de: 'DE',
  germany: 'DE',
  deutschland: 'DE',
  nemecko: 'DE',
  at: 'AT',
  austria: 'AT',
  osterreich: 'AT',
  rakousko: 'AT',
  ch: 'CH',
  switzerland: 'CH',
  schweiz: 'CH',
  svycarsko: 'CH',
  pl: 'PL',
  poland: 'PL',
  polska: 'PL',
  polsko: 'PL',
  hu: 'HU',
  hungary: 'HU',
  magyarorszag: 'HU',
  madarsko: 'HU',
  fr: 'FR',
  france: 'FR',
  francie: 'FR',
  it: 'IT',
  italy: 'IT',
  italia: 'IT',
  es: 'ES',
  spain: 'ES',
  espana: 'ES',
  nl: 'NL',
  netherlands: 'NL',
  nederland: 'NL',
  be: 'BE',
  belgium: 'BE',
  gb: 'GB',
  uk: 'GB',
  unitedkingdom: 'GB',
  greatbritain: 'GB',
  england: 'GB',
  us: 'US',
  usa: 'US',
  unitedstates: 'US',
  unitedstatesofamerica: 'US',
  ca: 'CA',
  canada: 'CA',
};

const foldName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/** ISO code for a country name/code, or null when not recognised. */
export function countryCodeFor(value: string): string | null {
  const key = foldName(value.trim());
  return key ? (COUNTRY_ALIASES[key] ?? null) : null;
}

interface PostalRule {
  pattern: RegExp;
  /** Canonical spacing/case for a value that already matches loosely. */
  format: (compact: string) => string;
  /** Loose shape accepted as formattable into `pattern`. */
  loose: RegExp;
}

const digits = (n: number): PostalRule => ({
  pattern: new RegExp(`^\\d{${n}}$`),
  loose: new RegExp(`^\\d{${n}}$`),
  format: (compact) => compact,
});
const spaced = (first: number, rest: number): PostalRule => ({
  pattern: new RegExp(`^\\d{${first}} \\d{${rest}}$`),
  loose: new RegExp(`^\\d{${first + rest}}$`),
  format: (compact) => `${compact.slice(0, first)} ${compact.slice(first)}`,
});

const POSTAL_RULES: Record<string, PostalRule> = {
  CZ: spaced(3, 2),
  SK: spaced(3, 2),
  PL: {
    pattern: /^\d{2}-\d{3}$/,
    loose: /^\d{5}$/,
    format: (compact) => `${compact.slice(0, 2)}-${compact.slice(2)}`,
  },
  DE: digits(5),
  FR: digits(5),
  IT: digits(5),
  ES: digits(5),
  AT: digits(4),
  CH: digits(4),
  HU: digits(4),
  BE: digits(4),
  NL: {
    pattern: /^\d{4} [A-Z]{2}$/,
    loose: /^\d{4}[A-Z]{2}$/,
    format: (compact) => `${compact.slice(0, 4)} ${compact.slice(4)}`,
  },
  US: {
    pattern: /^\d{5}(-\d{4})?$/,
    loose: /^\d{9}$/,
    format: (compact) => `${compact.slice(0, 5)}-${compact.slice(5)}`,
  },
  CA: {
    pattern: /^[A-Z]\d[A-Z] \d[A-Z]\d$/,
    loose: /^[A-Z]\d[A-Z]\d[A-Z]\d$/,
    format: (compact) => `${compact.slice(0, 3)} ${compact.slice(3)}`,
  },
  GB: {
    pattern: /^[A-Z]{1,2}\d[A-Z\d]? \d[A-Z]{2}$/,
    loose: /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/,
    format: (compact) => `${compact.slice(0, -3)} ${compact.slice(-3)}`,
  },
};

export interface PostalCheck {
  ok: boolean;
  /** Canonical form when the value is valid or only mis-spaced/cased. */
  normalized: string | null;
  /** False when the country has no rule here, so nothing was enforced. */
  enforced: boolean;
}

/**
 * Check a postal code against its country's shape. A value that is
 * right but mis-spaced or wrongly cased is `ok` with a `normalized`
 * form to offer; a value of the wrong shape is not ok and has no
 * normalized form. Unknown countries are not enforced.
 */
export function checkPostalCode(value: string, country: string): PostalCheck {
  const code = countryCodeFor(country);
  const rule = code ? POSTAL_RULES[code] : undefined;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!rule) return { ok: true, normalized: trimmed || null, enforced: false };
  const upper = trimmed.toUpperCase();
  if (rule.pattern.test(upper)) return { ok: true, normalized: upper, enforced: true };
  const compact = upper.replace(/[\s-]/g, '');
  if (rule.loose.test(compact))
    return { ok: true, normalized: rule.format(compact), enforced: true };
  return { ok: false, normalized: null, enforced: true };
}

/** Common provider domains, for typo suggestions only. */
const KNOWN_DOMAINS = [
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'yahoo.com',
  'icloud.com',
  'seznam.cz',
  'email.cz',
  'centrum.cz',
];

export interface EmailCheck {
  ok: boolean;
  /** Trimmed address with a lower-cased domain, when parseable. */
  normalized: string | null;
  /** Likely intended address when the domain is a near-miss typo. */
  suggestion: string | null;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = Math.min(
        (row[j] as number) + 1,
        (row[j - 1] as number) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = row[j] as number;
      row[j] = next;
    }
  }
  return row[b.length] as number;
}

/**
 * Stricter than the base engine's single regex: one `@`, no leading/
 * trailing/consecutive dots in the local part, dotted domain labels
 * that neither start nor end with a hyphen, a TLD of 2+ letters, and
 * RFC length caps. A domain within edit distance 2 of a well-known
 * provider (but not equal to it) earns a typo suggestion.
 */
export function checkEmailAddress(value: string): EmailCheck {
  const trimmed = value.trim();
  const at = trimmed.lastIndexOf('@');
  if (at <= 0 || at !== trimmed.indexOf('@'))
    return { ok: false, normalized: null, suggestion: null };
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1).toLowerCase();
  const labels = domain.split('.');
  const ok =
    trimmed.length <= 254 &&
    local.length <= 64 &&
    !/^\.|\.$|\.\./.test(local) &&
    !/\s/.test(trimmed) &&
    labels.length >= 2 &&
    labels.every((label) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(label)) &&
    /^[a-z]{2,}$/.test(labels[labels.length - 1] as string);
  if (!ok) return { ok: false, normalized: null, suggestion: null };
  const normalized = `${local}@${domain}`;
  let suggestion: string | null = null;
  if (!KNOWN_DOMAINS.includes(domain)) {
    const near = KNOWN_DOMAINS.map((known) => ({ known, d: editDistance(domain, known) }))
      .filter(({ d }) => d > 0 && d <= 2)
      .sort((a, b) => a.d - b.d)[0];
    if (near) suggestion = `${local}@${near.known}`;
  }
  return { ok: true, normalized, suggestion };
}

const POSTAL_KINDS: MergeKind[] = ['letters', 'envelopes', 'labels', 'directory'];

// C0 controls other than tab/LF/CR, plus DEL, by code point so no
// control character sits in a regex literal.
function hasControlCharacters(cell: string): boolean {
  for (const char of cell) {
    const code = char.codePointAt(0) ?? 0;
    if (
      code <= 0x08 ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f
    )
      return true;
  }
  return false;
}

/**
 * Deep-validate every included recipient. Issues come back in record
 * order; within a record, name → address → city → postal → country →
 * email → cell hygiene, so a report reads the way the envelope does.
 */
export function validateRecipientsDeep(
  value: unknown,
  options: RecipientValidationOptions = {},
): RecipientValidationReport {
  const table = normalizeRecipientTable(value);
  const mapping = matchFields(table.fields);
  const requireEmail = options.requireEmail ?? options.kind === 'email';
  const requirePostal =
    options.requirePostal ?? (options.kind ? POSTAL_KINDS.includes(options.kind) : true);
  const maxLength = options.maxValueLength ?? 200;
  const get = (record: Record<string, string>, key: string) =>
    (mapping[key] ? record[mapping[key] as string] : '')?.trim() ?? '';

  const issues: RecipientValidationIssue[] = [];
  const validIndexes: number[] = [];
  const invalidIndexes: number[] = [];
  const seenEmails = new Map<string, number>();
  let checked = 0;

  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    checked++;
    const mine: RecipientValidationIssue[] = [];
    const add = (issue: Omit<RecipientValidationIssue, 'index'>) => mine.push({ index, ...issue });

    if (!get(record, 'FirstName') && !get(record, 'LastName') && !get(record, 'Company'))
      add({ code: 'missing-name', field: 'LastName', severity: 'error' });
    if (mapping.Address1 && !get(record, 'Address1'))
      add({
        code: 'missing-address',
        field: 'Address1',
        severity: requirePostal ? 'error' : 'warning',
      });
    if (requirePostal && mapping.City && !get(record, 'City'))
      add({ code: 'missing-city', field: 'City', severity: 'error' });

    const countryRaw = get(record, 'Country') || (options.defaultCountry ?? '');
    const postal = get(record, 'PostalCode');
    if (requirePostal && mapping.PostalCode && !postal)
      add({ code: 'missing-postal-code', field: 'PostalCode', severity: 'error' });
    if (postal && countryRaw) {
      const check = checkPostalCode(postal, countryRaw);
      if (!check.ok) add({ code: 'invalid-postal-code', field: 'PostalCode', severity: 'error' });
      else if (check.normalized && check.normalized !== postal)
        add({
          code: 'invalid-postal-code',
          field: 'PostalCode',
          severity: 'warning',
          suggestion: check.normalized,
        });
    }
    if (get(record, 'Country') && !countryCodeFor(get(record, 'Country')))
      add({ code: 'unknown-country', field: 'Country', severity: 'warning' });

    const email = get(record, 'Email');
    if (!email) {
      if (requireEmail) add({ code: 'missing-email', field: 'Email', severity: 'error' });
    } else {
      const check = checkEmailAddress(email);
      if (!check.ok) add({ code: 'invalid-email', field: 'Email', severity: 'error' });
      else {
        if (check.suggestion)
          add({
            code: 'invalid-email',
            field: 'Email',
            severity: 'warning',
            suggestion: check.suggestion,
          });
        const key = (check.normalized as string).toLowerCase();
        const first = seenEmails.get(key);
        if (first !== undefined)
          add({ code: 'duplicate-email', field: 'Email', severity: 'warning', duplicateOf: first });
        else seenEmails.set(key, index);
      }
    }

    for (const field of table.fields) {
      const cell = record[field] ?? '';
      if (hasControlCharacters(cell))
        add({ code: 'control-characters', field, severity: 'warning' });
      if (cell.length > maxLength) add({ code: 'overlong-value', field, severity: 'warning' });
    }

    issues.push(...mine);
    (mine.some((issue) => issue.severity === 'error') ? invalidIndexes : validIndexes).push(index);
  });

  return {
    issues,
    checked,
    excluded: table.records.length - checked,
    errors: issues.filter((issue) => issue.severity === 'error').length,
    warnings: issues.filter((issue) => issue.severity === 'warning').length,
    validIndexes,
    invalidIndexes,
    ok: invalidIndexes.length === 0,
  };
}

export interface RecipientFix {
  index: number;
  /** Raw source field whose cell changes. */
  field: string;
  from: string;
  to: string;
  reason: 'whitespace' | 'postal-format' | 'email-domain-case' | 'country-code';
}

/**
 * Plan the value-preserving tidy-ups for included recipients: trim and
 * collapse whitespace, canonical postal spacing/case, lower-cased
 * email domain, and a recognised country name replaced by its ISO
 * code. Nothing is invented — a missing or malformed value is left
 * for `validateRecipientsDeep` to report, not silently repaired.
 */
export function recipientFixPlan(
  value: unknown,
  options: RecipientValidationOptions = {},
): RecipientFix[] {
  const table = normalizeRecipientTable(value);
  const mapping = matchFields(table.fields);
  const fixes: RecipientFix[] = [];
  table.records.forEach((record, index) => {
    if (!table.included[index]) return;
    for (const field of table.fields) {
      const from = record[field] ?? '';
      let to = from.trim().replace(/\s+/g, ' ');
      let reason: RecipientFix['reason'] = 'whitespace';
      if (field === mapping.PostalCode && to) {
        const country =
          (mapping.Country ? record[mapping.Country] : '')?.trim() ||
          (options.defaultCountry ?? '');
        const normalized = country ? checkPostalCode(to, country).normalized : null;
        if (normalized && normalized !== to) {
          to = normalized;
          reason = 'postal-format';
        }
      } else if (field === mapping.Email && to) {
        const normalized = checkEmailAddress(to).normalized;
        if (normalized && normalized !== to) {
          to = normalized;
          reason = 'email-domain-case';
        }
      } else if (field === mapping.Country && to) {
        const code = countryCodeFor(to);
        if (code && code !== to) {
          to = code;
          reason = 'country-code';
        }
      }
      if (to !== from) fixes.push({ index, field, from, to, reason });
    }
  });
  return fixes;
}

/** Apply a fix plan, returning a new table; stale fixes are skipped. */
export function applyRecipientFixes(value: unknown, fixes: RecipientFix[]): RecipientTable {
  const table = normalizeRecipientTable(value);
  const records = table.records.map((record) => ({ ...record }));
  for (const fix of fixes) {
    const record = records[fix.index];
    if (record && record[fix.field] === fix.from) record[fix.field] = fix.to;
  }
  return { fields: [...table.fields], records, included: [...table.included] };
}

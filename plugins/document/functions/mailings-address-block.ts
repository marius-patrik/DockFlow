/**
 * Document §8 Mailings — Address Block / Greeting Line format options.
 * Pure and junk-tolerant: the dialog choices behind the two inserts
 * (name format, company line, country inclusion, city-line order,
 * greeting format, invalid-name fallback) over a recipient record and
 * a canonical-field mapping (see matchFields in mailings.ts). Panel
 * wiring remains separate checklist work.
 */
import { matchFields } from './mailings';

export const ADDRESS_NAME_FORMATS = [
  'title-first-last',
  'first-last',
  'last-first',
  'title-last',
  'first',
  'last',
  'none',
] as const;
export type AddressNameFormat = (typeof ADDRESS_NAME_FORMATS)[number];

export const ADDRESS_COUNTRY_MODES = ['never', 'always', 'if-different'] as const;
export type AddressCountryMode = (typeof ADDRESS_COUNTRY_MODES)[number];

export const ADDRESS_CITY_LINE_ORDERS = ['postal-city', 'city-state-postal'] as const;
export type AddressCityLineOrder = (typeof ADDRESS_CITY_LINE_ORDERS)[number];

export interface AddressBlockOptions {
  nameFormat: AddressNameFormat;
  /** Include the company line when present. */
  company: boolean;
  country: AddressCountryMode;
  /** Home country for `if-different`; blank means unknown, so the country shows. */
  homeCountry: string;
  cityLine: AddressCityLineOrder;
}

export const GREETING_FORMATS = [
  'dear-title-last',
  'dear-first-last',
  'dear-first',
  'dear-title-first-last',
  'hello-first',
  'hello-first-last',
] as const;
export type GreetingFormat = (typeof GREETING_FORMATS)[number];

export interface GreetingLineOptions {
  format: GreetingFormat;
  /** Used when the name parts the format needs are missing. */
  invalidFallback: string;
}

const MAX_PART_LENGTH = 200;
const DEFAULT_INVALID_FALLBACK = 'Dear Sir or Madam,';

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

const clean = (value: unknown): string =>
  (typeof value === 'string' ? value : value == null ? '' : String(value))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PART_LENGTH);

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

type Mapping = Record<string, string | null>;

function parts(record: unknown, mapping?: Mapping | null) {
  const raw = record && typeof record === 'object' ? (record as Record<string, unknown>) : {};
  const map = mapping ?? matchFields(Object.keys(raw));
  const get = (key: string) => {
    const field = map[key];
    return field ? clean(raw[field]) : '';
  };
  return {
    title: get('Title'),
    first: get('FirstName'),
    middle: get('MiddleName'),
    last: get('LastName'),
    suffix: get('Suffix'),
    company: get('Company'),
    address1: get('Address1'),
    address2: get('Address2'),
    city: get('City'),
    state: get('State'),
    postal: get('PostalCode'),
    country: get('Country'),
  };
}

type Parts = ReturnType<typeof parts>;

function formatName(p: Parts, format: AddressNameFormat): string {
  const given = [p.first, p.middle].filter(Boolean).join(' ');
  const withSuffix = (name: string) => (name && p.suffix ? `${name} ${p.suffix}` : name);
  switch (format) {
    case 'title-first-last':
      return withSuffix([p.title, given, p.last].filter(Boolean).join(' '));
    case 'first-last':
      return withSuffix([given, p.last].filter(Boolean).join(' '));
    case 'last-first':
      return withSuffix(
        p.last && given ? `${p.last}, ${given}` : [p.last, given].filter(Boolean).join(' '),
      );
    case 'title-last':
      return withSuffix([p.title, p.last].filter(Boolean).join(' '));
    case 'first':
      return p.first;
    case 'last':
      return withSuffix(p.last);
    case 'none':
      return '';
  }
}

export function normalizeAddressBlockOptions(value: unknown): AddressBlockOptions {
  const raw = value && typeof value === 'object' ? (value as Partial<AddressBlockOptions>) : {};
  return {
    nameFormat: oneOf(raw.nameFormat, ADDRESS_NAME_FORMATS, 'title-first-last'),
    company: raw.company !== false,
    country: oneOf(raw.country, ADDRESS_COUNTRY_MODES, 'never'),
    homeCountry: clean(raw.homeCountry),
    cityLine: oneOf(raw.cityLine, ADDRESS_CITY_LINE_ORDERS, 'postal-city'),
  };
}

export function normalizeGreetingLineOptions(value: unknown): GreetingLineOptions {
  const raw = value && typeof value === 'object' ? (value as Partial<GreetingLineOptions>) : {};
  return {
    format: oneOf(raw.format, GREETING_FORMATS, 'dear-title-last'),
    invalidFallback: clean(raw.invalidFallback) || DEFAULT_INVALID_FALLBACK,
  };
}

/** Compose an address block honouring the dialog format options. */
export function formatAddressBlock(
  record: unknown,
  mapping?: Mapping | null,
  options?: Partial<AddressBlockOptions> | null,
): string {
  const opts = normalizeAddressBlockOptions(options);
  const p = parts(record, mapping);
  const cityLine =
    opts.cityLine === 'city-state-postal'
      ? [[p.city, p.state].filter(Boolean).join(', '), p.postal].filter(Boolean).join(' ')
      : [p.postal, p.city, p.state].filter(Boolean).join(' ');
  const showCountry =
    opts.country === 'always' ||
    (opts.country === 'if-different' &&
      (!opts.homeCountry || fold(p.country) !== fold(opts.homeCountry)));
  return [
    formatName(p, opts.nameFormat),
    opts.company ? p.company : '',
    p.address1,
    p.address2,
    cityLine,
    showCountry ? p.country : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Compose a greeting line. A format whose required name parts are
 * missing is an invalid recipient name and yields the fallback,
 * matching the Greeting Line dialog instead of silently degrading.
 */
export function formatGreetingLine(
  record: unknown,
  mapping?: Mapping | null,
  options?: Partial<GreetingLineOptions> | null,
): string {
  const opts = normalizeGreetingLineOptions(options);
  const p = parts(record, mapping);
  const needsFirst = opts.format.includes('first');
  const needsLast = opts.format.includes('last');
  if ((needsFirst && !p.first) || (needsLast && !p.last)) return opts.invalidFallback;
  const name =
    opts.format === 'dear-title-last'
      ? [p.title, p.last].filter(Boolean).join(' ')
      : opts.format === 'dear-title-first-last'
        ? [p.title, p.first, p.last].filter(Boolean).join(' ')
        : opts.format.endsWith('first-last')
          ? [p.first, p.last].filter(Boolean).join(' ')
          : p.first;
  return `${opts.format.startsWith('hello') ? 'Hello' : 'Dear'} ${name},`;
}

export function addressBlockCatalogue() {
  return {
    nameFormats: [...ADDRESS_NAME_FORMATS],
    countryModes: [...ADDRESS_COUNTRY_MODES],
    cityLineOrders: [...ADDRESS_CITY_LINE_ORDERS],
    greetingFormats: [...GREETING_FORMATS],
    defaults: {
      addressBlock: normalizeAddressBlockOptions(null),
      greetingLine: normalizeGreetingLineOptions(null),
    },
  };
}

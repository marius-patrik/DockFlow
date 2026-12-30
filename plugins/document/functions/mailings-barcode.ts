/**
 * Document §8 Mailings — Insert Barcode engine
 * (.agents/notes/requirements/document-mailings.md).
 *
 * Word's Mailings → Insert Barcode (and the DISPLAYBARCODE /
 * MERGEBARCODE / BARCODE fields behind it) was status-only: the field
 * catalogue names it, nothing computes the bars. This engine computes
 * them with no barcode font or dependency: POSTNET (the USPS envelope
 * barcode, 5/9/11-digit ZIP + check digit, tall/short bars), Code 39
 * (start/stop, optional mod-43 check character, wide/narrow element
 * widths) and EAN-13 / UPC-A (check digit, L/G/R parity modules).
 * Field instructions compose and parse back, and a batch plan encodes
 * one recipient field for every included record, naming every record
 * whose value cannot encode instead of silently dropping it.
 * Pure and junk-tolerant like `mailings.ts`; invalid input refuses by
 * name. Rendering the bars is the panel's job — the output here is
 * the exact bar/module sequence a renderer draws.
 */

import { normalizeRecipientTable } from './mailings';

export type BarcodeKind = 'postnet' | 'code39' | 'ean13' | 'upca';

export const BARCODE_KINDS: BarcodeKind[] = ['postnet', 'code39', 'ean13', 'upca'];

/** Word DISPLAYBARCODE type token per kind. */
export const BARCODE_FIELD_TYPES: Record<BarcodeKind, string> = {
  postnet: 'POSTNET',
  code39: 'CODE39',
  ean13: 'EAN13',
  upca: 'UPCA',
};

export type BarcodeResult<T> = { ok: true; value: T } | { ok: false; error: string };

const refuse = <T>(error: string): BarcodeResult<T> => ({ ok: false, error });

// ---------------------------------------------------------------- POSTNET

/** Tall-bar weights per position; a digit is the sum of its tall bars (0 = 7+4). */
const POSTNET_PATTERNS: Record<string, string> = {
  '0': '11000',
  '1': '00011',
  '2': '00101',
  '3': '00110',
  '4': '01001',
  '5': '01010',
  '6': '01100',
  '7': '10001',
  '8': '10010',
  '9': '10100',
};

export interface PostnetBarcode {
  kind: 'postnet';
  /** ZIP digits as given, separators removed (5, 9 or 11 digits). */
  zip: string;
  /** Check digit: makes the digit sum a multiple of 10. */
  checkDigit: string;
  /** Frame bar, five bars per digit (ZIP + check), frame bar. */
  bars: ('tall' | 'short')[];
}

/**
 * Encode a USPS POSTNET barcode from a 5-digit ZIP, ZIP+4 (9) or
 * delivery-point (11) code. Hyphens/spaces are ignored; anything else
 * refuses by name.
 */
export function postnetBarcode(value: unknown): BarcodeResult<PostnetBarcode> {
  const zip = typeof value === 'string' ? value.replace(/[\s-]/g, '') : '';
  if (!/^\d+$/.test(zip)) return refuse('postnet-not-digits');
  if (![5, 9, 11].includes(zip.length)) return refuse('postnet-length');
  const sum = [...zip].reduce((total, digit) => total + Number(digit), 0);
  const checkDigit = String((10 - (sum % 10)) % 10);
  const bars: PostnetBarcode['bars'] = ['tall'];
  for (const digit of zip + checkDigit) {
    for (const bit of POSTNET_PATTERNS[digit] as string) {
      bars.push(bit === '1' ? 'tall' : 'short');
    }
  }
  bars.push('tall');
  return { ok: true, value: { kind: 'postnet', zip, checkDigit, bars } };
}

// ---------------------------------------------------------------- Code 39

/** Mod-43 value order; index in this string is the character value. */
export const CODE39_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';

/** Nine elements per character (bar, space, …, bar); 1 = wide, exactly three wide.
 * Aligned with CODE39_CHARSET plus the `*` start/stop character. */
const CODE39_PATTERNS = new Map(
  [...`${CODE39_CHARSET}*`].map((char, index) => [
    char,
    [
      '000110100',
      '100100001',
      '001100001',
      '101100000',
      '000110001',
      '100110000',
      '001110000',
      '000100101',
      '100100100',
      '001100100',
      '100001001',
      '001001001',
      '101001000',
      '000011001',
      '100011000',
      '001011000',
      '000001101',
      '100001100',
      '001001100',
      '000011100',
      '100000011',
      '001000011',
      '101000010',
      '000010011',
      '100010010',
      '001010010',
      '000000111',
      '100000110',
      '001000110',
      '000001110',
      '110000001',
      '011000001',
      '111000000',
      '010010001',
      '110010000',
      '011010000',
      '010000101',
      '110000100',
      '011000100',
      '010101000',
      '010100010',
      '010001010',
      '000101010',
      '010010100',
    ][index] as string,
  ]),
);

export interface Code39Element {
  bar: boolean;
  wide: boolean;
}

export interface Code39Barcode {
  kind: 'code39';
  /** Encoded text, upper-cased, without start/stop or check character. */
  text: string;
  /** Mod-43 check character when requested, else null. */
  checkCharacter: string | null;
  /** `*` + text + check + `*`, the full symbol text. */
  symbol: string;
  /** Alternating bar/space elements incl. narrow inter-character gaps. */
  elements: Code39Element[];
}

/** Encode Code 39. Lower-case folds to upper; characters outside the charset refuse by name. */
export function code39Barcode(
  value: unknown,
  options: { checkCharacter?: boolean } = {},
): BarcodeResult<Code39Barcode> {
  const text = typeof value === 'string' ? value.toUpperCase() : '';
  if (!text) return refuse('code39-empty');
  for (const char of text) {
    if (!CODE39_CHARSET.includes(char)) return refuse(`code39-character:${char}`);
  }
  const checkCharacter = options.checkCharacter
    ? (CODE39_CHARSET[
        [...text].reduce((total, char) => total + CODE39_CHARSET.indexOf(char), 0) % 43
      ] as string)
    : null;
  const symbol = `*${text}${checkCharacter ?? ''}*`;
  const elements: Code39Element[] = [];
  [...symbol].forEach((char, index) => {
    if (index > 0) elements.push({ bar: false, wide: false });
    [...(CODE39_PATTERNS.get(char) as string)].forEach((bit, position) => {
      elements.push({ bar: position % 2 === 0, wide: bit === '1' });
    });
  });
  return { ok: true, value: { kind: 'code39', text, checkCharacter, symbol, elements } };
}

// ---------------------------------------------------------------- EAN-13 / UPC-A

const EAN_L = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const EAN_G = [
  '0100111',
  '0110011',
  '0011011',
  '0100001',
  '0011101',
  '0111001',
  '0000101',
  '0010001',
  '0001001',
  '0010111',
];
const EAN_FIRST_DIGIT_PARITY = [
  'LLLLLL',
  'LLGLGG',
  'LLGGLG',
  'LLGGGL',
  'LGLLGG',
  'LGGLLG',
  'LGGGLL',
  'LGLGLG',
  'LGLGGL',
  'LGGLGL',
];

const complement = (bits: string) => [...bits].map((bit) => (bit === '1' ? '0' : '1')).join('');

/** EAN-13 check digit for the first 12 digits (weights 1,3 from the left). */
export function ean13CheckDigit(first12: string): string {
  const sum = [...first12].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 1 : 3),
    0,
  );
  return String((10 - (sum % 10)) % 10);
}

export interface Ean13Barcode {
  kind: 'ean13' | 'upca';
  /** Full digit string including check digit (13, or 12 for UPC-A). */
  digits: string;
  checkDigit: string;
  /** 95 modules, 1 = bar: guard, left digits, centre guard, right digits, guard. */
  modules: string;
}

function ean13Modules(digits13: string): string {
  const parity = EAN_FIRST_DIGIT_PARITY[Number(digits13[0])] as string;
  let modules = '101';
  for (let i = 0; i < 6; i++) {
    const digit = Number(digits13[i + 1]);
    modules += parity[i] === 'L' ? EAN_L[digit] : EAN_G[digit];
  }
  modules += '01010';
  for (let i = 0; i < 6; i++) {
    modules += complement(EAN_L[Number(digits13[i + 7])] as string);
  }
  return `${modules}101`;
}

/**
 * Encode EAN-13 from 12 digits (check digit computed) or 13 (check
 * digit verified — a mismatch refuses, never silently corrected).
 */
export function ean13Barcode(value: unknown): BarcodeResult<Ean13Barcode> {
  const digits = typeof value === 'string' ? value.replace(/[\s-]/g, '') : '';
  if (!/^\d+$/.test(digits)) return refuse('ean13-not-digits');
  if (digits.length !== 12 && digits.length !== 13) return refuse('ean13-length');
  const checkDigit = ean13CheckDigit(digits.slice(0, 12));
  if (digits.length === 13 && digits[12] !== checkDigit) return refuse('ean13-check-digit');
  const full = digits.length === 13 ? digits : digits + checkDigit;
  return {
    ok: true,
    value: { kind: 'ean13', digits: full, checkDigit, modules: ean13Modules(full) },
  };
}

/** Encode UPC-A (EAN-13 with a leading 0) from 11 or 12 digits. */
export function upcaBarcode(value: unknown): BarcodeResult<Ean13Barcode> {
  const digits = typeof value === 'string' ? value.replace(/[\s-]/g, '') : '';
  if (!/^\d+$/.test(digits)) return refuse('upca-not-digits');
  if (digits.length !== 11 && digits.length !== 12) return refuse('upca-length');
  const encoded = ean13Barcode(`0${digits}`);
  if (!encoded.ok) return refuse(encoded.error.replace('ean13', 'upca'));
  return {
    ok: true,
    value: { ...encoded.value, kind: 'upca', digits: encoded.value.digits.slice(1) },
  };
}

export type AnyBarcode = PostnetBarcode | Code39Barcode | Ean13Barcode;

/** Encode any supported kind; unknown kinds refuse by name. */
export function encodeBarcode(
  kind: unknown,
  value: unknown,
  options: { checkCharacter?: boolean } = {},
): BarcodeResult<AnyBarcode> {
  switch (kind) {
    case 'postnet':
      return postnetBarcode(value);
    case 'code39':
      return code39Barcode(value, options);
    case 'ean13':
      return ean13Barcode(value);
    case 'upca':
      return upcaBarcode(value);
    default:
      return refuse(`barcode-kind:${String(kind)}`);
  }
}

// ---------------------------------------------------------------- field instructions

export interface BarcodeFieldOptions {
  /** `\t` — show the encoded text under the bars. */
  showText?: boolean;
  /** `\h` — bar height in twips (1/1440 inch), positive. */
  heightTwips?: number;
  /** `\s` — scaling percent, 1–1000. */
  scalePercent?: number;
  /** Code 39 mod-43 check character (engine option, not a field switch). */
  checkCharacter?: boolean;
}

const quoteFieldValue = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function fieldSwitches(options: BarcodeFieldOptions): BarcodeResult<string> {
  let switches = '';
  if (options.showText) switches += ' \\t';
  if (options.heightTwips !== undefined) {
    if (!Number.isInteger(options.heightTwips) || options.heightTwips <= 0) {
      return refuse('barcode-height');
    }
    switches += ` \\h ${options.heightTwips}`;
  }
  if (options.scalePercent !== undefined) {
    if (
      !Number.isInteger(options.scalePercent) ||
      options.scalePercent < 1 ||
      options.scalePercent > 1000
    ) {
      return refuse('barcode-scale');
    }
    switches += ` \\s ${options.scalePercent}`;
  }
  return { ok: true, value: switches };
}

/**
 * Compose a DISPLAYBARCODE field instruction. The value is validated
 * by encoding it first — an unencodable value refuses instead of
 * producing a field Word would render as an error.
 */
export function displayBarcodeField(
  kind: BarcodeKind,
  value: string,
  options: BarcodeFieldOptions = {},
): BarcodeResult<string> {
  const encoded = encodeBarcode(kind, value, options);
  if (!encoded.ok) return encoded;
  const switches = fieldSwitches(options);
  if (!switches.ok) return switches;
  return {
    ok: true,
    value: `DISPLAYBARCODE ${quoteFieldValue(value)} ${BARCODE_FIELD_TYPES[kind]}${switches.value}`,
  };
}

/** Compose a MERGEBARCODE field instruction bound to a recipient field. */
export function mergeBarcodeField(
  kind: BarcodeKind,
  field: string,
  options: BarcodeFieldOptions = {},
): BarcodeResult<string> {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(field)) return refuse('barcode-field-name');
  const switches = fieldSwitches(options);
  if (!switches.ok) return switches;
  return {
    ok: true,
    value: `MERGEBARCODE ${field} ${BARCODE_FIELD_TYPES[kind]}${switches.value}`,
  };
}

/** Compose the legacy BARCODE field (POSTNET; `\u` USPS, `\b` adds the FIM pattern). */
export function postnetBarcodeField(
  zip: string,
  options: { fim?: boolean } = {},
): BarcodeResult<string> {
  const encoded = postnetBarcode(zip);
  if (!encoded.ok) return encoded;
  return {
    ok: true,
    value: `BARCODE ${quoteFieldValue(encoded.value.zip)} \\u${options.fim ? ' \\b' : ''}`,
  };
}

export interface ParsedBarcodeField {
  field: 'DISPLAYBARCODE' | 'MERGEBARCODE' | 'BARCODE';
  kind: BarcodeKind;
  /** Literal value (DISPLAYBARCODE/BARCODE) or recipient field name (MERGEBARCODE). */
  value: string;
  showText: boolean;
  heightTwips: number | null;
  scalePercent: number | null;
  fim: boolean;
}

const KIND_BY_FIELD_TYPE = new Map<string, BarcodeKind>([
  ['POSTNET', 'postnet'],
  ['CODE39', 'code39'],
  ['EAN13', 'ean13'],
  ['UPCA', 'upca'],
]);

/** Apply one parsed switch; returns the named refusal, or null on success. */
function applyBarcodeSwitch(
  parsed: ParsedBarcodeField,
  name: string,
  argument: string | undefined,
): string | null {
  if (name === 't') parsed.showText = true;
  else if (name === 'b') parsed.fim = true;
  else if (name === 'u') parsed.kind = 'postnet';
  else if (name === 'h' || name === 's') {
    const amount = Number(argument);
    if (!Number.isInteger(amount) || amount <= 0) return `barcode-field-switch:\\${name}`;
    if (name === 'h') parsed.heightTwips = amount;
    else parsed.scalePercent = amount;
  } else return `barcode-field-switch:\\${name}`;
  return null;
}

/**
 * Parse a barcode field instruction back. Unknown field names, types
 * and switches refuse by name — nothing is silently ignored.
 */
export function parseBarcodeField(instruction: unknown): BarcodeResult<ParsedBarcodeField> {
  const text = typeof instruction === 'string' ? instruction.trim() : '';
  const match = /^(DISPLAYBARCODE|MERGEBARCODE|BARCODE)\s+(?:"((?:\\.|[^"\\])*)"|(\S+))(.*)$/.exec(
    text,
  );
  if (!match) return refuse('barcode-field-syntax');
  const field = match[1] as ParsedBarcodeField['field'];
  const value = match[2] !== undefined ? match[2].replace(/\\(.)/g, '$1') : (match[3] as string);
  let rest = (match[4] as string).trim();
  let kind: BarcodeKind = 'postnet';
  if (field !== 'BARCODE') {
    const typeMatch = /^(\S+)\s*(.*)$/.exec(rest);
    const parsedKind = typeMatch ? KIND_BY_FIELD_TYPE.get(typeMatch[1] as string) : undefined;
    if (!parsedKind) return refuse(`barcode-field-type:${typeMatch?.[1] ?? ''}`);
    kind = parsedKind;
    rest = ((typeMatch as RegExpExecArray)[2] as string).trim();
  }
  const parsed: ParsedBarcodeField = {
    field,
    kind,
    value,
    showText: false,
    heightTwips: null,
    scalePercent: null,
    fim: false,
  };
  while (rest) {
    const switchMatch = /^\\([a-z])(?:\s+([^\\\s]\S*))?\s*(.*)$/.exec(rest);
    if (!switchMatch) return refuse('barcode-field-syntax');
    const [, name, argument, tail] = switchMatch as unknown as [
      string,
      string,
      string | undefined,
      string,
    ];
    const error = applyBarcodeSwitch(parsed, name, argument);
    if (error) return refuse(error);
    rest = (tail ?? '').trim();
  }
  return { ok: true, value: parsed };
}

// ---------------------------------------------------------------- batch plan

export interface BarcodeBatchEntry {
  /** Index into table.records. */
  index: number;
  /** 1-based position among included records. */
  recordNumber: number;
  barcode: AnyBarcode;
}

export interface BarcodeBatchPlan {
  kind: BarcodeKind;
  /** Recipient field the values came from (resolved against the table). */
  field: string;
  entries: BarcodeBatchEntry[];
  /** Named per-record refusals, e.g. `record-3:postnet-length`. */
  issues: string[];
}

/**
 * Encode one recipient field for every included record (the envelope
 * POSTNET-from-PostalCode run). Excluded records are skipped; included
 * records whose value cannot encode land in `issues` by record number.
 */
export function barcodeBatchPlan(
  table: unknown,
  kind: BarcodeKind,
  field: string,
  options: { checkCharacter?: boolean } = {},
): BarcodeBatchPlan {
  const normalized = normalizeRecipientTable(table);
  const resolved =
    normalized.fields.find((candidate) => candidate.toLowerCase() === field.toLowerCase()) ?? field;
  const entries: BarcodeBatchEntry[] = [];
  const issues: string[] = [];
  if (!normalized.fields.includes(resolved)) {
    return { kind, field: resolved, entries, issues: [`barcode-field-unknown:${field}`] };
  }
  let recordNumber = 0;
  normalized.records.forEach((record, index) => {
    if (!normalized.included[index]) return;
    recordNumber++;
    const encoded = encodeBarcode(kind, record[resolved] ?? '', options);
    if (encoded.ok) entries.push({ index, recordNumber, barcode: encoded.value });
    else issues.push(`record-${recordNumber}:${encoded.error}`);
  });
  return { kind, field: resolved, entries, issues };
}

/** Catalogue for the Insert Barcode picker. */
export function barcodeCatalogue() {
  return BARCODE_KINDS.map((kind) => ({
    kind,
    fieldType: BARCODE_FIELD_TYPES[kind],
    charset: kind === 'code39' ? CODE39_CHARSET : '0123456789',
  }));
}

/**
 * Document §8 Mailings return-address default engine.
 * Pure functions: the envelope/label return address defaults from the
 * user's info (name + mailing address, Word's User Information), a
 * remembered default saved from a previous envelope wins over user
 * info, an explicit edit wins over both, and Omit suppresses the
 * return address entirely. Junk-tolerant at the boundary: persisted
 * or imported user-info shapes normalise defensively, unknown keys
 * drop, lines and lengths are capped. Dialog/settings wiring remains
 * separate checklist work.
 */

export interface MailingUserInfo {
  name: string;
  company: string;
  /** Free-text mailing address as typed in user info, one line per row. */
  mailingAddress: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

const MAX_LINE_LENGTH = 120;
export const MAX_RETURN_ADDRESS_LINES = 8;

const cleanLine = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE_LENGTH) : '';

const cleanBlock = (value: unknown): string =>
  typeof value === 'string'
    ? value
        .split(/\r\n|\r|\n/)
        .map(cleanLine)
        .filter(Boolean)
        .slice(0, MAX_RETURN_ADDRESS_LINES)
        .join('\n')
    : '';

/** Normalise an unknown persisted/imported user-info shape. */
export function normalizeMailingUserInfo(value: unknown): MailingUserInfo {
  const raw = (value ?? {}) as Record<string, unknown>;
  return {
    name: cleanLine(raw.name),
    company: cleanLine(raw.company),
    mailingAddress: cleanBlock(raw.mailingAddress ?? raw.address),
    address1: cleanLine(raw.address1),
    address2: cleanLine(raw.address2),
    city: cleanLine(raw.city),
    state: cleanLine(raw.state),
    postalCode: cleanLine(raw.postalCode),
    country: cleanLine(raw.country),
  };
}

export interface ReturnAddressOptions {
  includeCompany?: boolean;
  includeCountry?: boolean;
}

/**
 * Compose return-address lines from user info. Structured address
 * parts win when any are present; otherwise the free-text mailing
 * address is used as typed. The name leads unless it already opens
 * the free-text block.
 */
export function returnAddressLines(
  info: MailingUserInfo,
  options: ReturnAddressOptions = {},
): string[] {
  const structured = [info.address1, info.address2].filter(Boolean);
  const cityLine = [info.postalCode, info.city, info.state].filter(Boolean).join(' ');
  const body =
    structured.length > 0 || cityLine
      ? [...structured, cityLine].filter(Boolean)
      : info.mailingAddress.split('\n').filter(Boolean);
  const lines: string[] = [];
  const push = (line: string) => {
    if (line && lines[lines.length - 1]?.toLowerCase() !== line.toLowerCase()) lines.push(line);
  };
  push(info.name);
  if (options.includeCompany !== false) push(info.company);
  for (const line of body) push(line);
  if (options.includeCountry) push(info.country);
  return lines.slice(0, MAX_RETURN_ADDRESS_LINES);
}

export type ReturnAddressSource = 'omit' | 'override' | 'saved-default' | 'user-info' | 'none';

export interface ResolvedReturnAddress {
  lines: string[];
  text: string;
  source: ReturnAddressSource;
}

export interface ResolveReturnAddressInput extends ReturnAddressOptions {
  userInfo?: unknown;
  /** Address typed in the envelope/label dialog; blank means untouched. */
  override?: string;
  /** Remembered default from a previous envelope, if one was saved. */
  savedDefault?: string;
  omit?: boolean;
}

/**
 * Resolve the return address an envelope/label starts with:
 * omit > explicit override > saved default > user info > none.
 */
export function resolveReturnAddress(input: ResolveReturnAddressInput): ResolvedReturnAddress {
  if (input.omit) return { lines: [], text: '', source: 'omit' };
  const override = cleanBlock(input.override);
  if (override) return { lines: override.split('\n'), text: override, source: 'override' };
  const savedDefault = cleanBlock(input.savedDefault);
  if (savedDefault)
    return { lines: savedDefault.split('\n'), text: savedDefault, source: 'saved-default' };
  const lines = returnAddressLines(normalizeMailingUserInfo(input.userInfo), input);
  if (lines.length > 0) return { lines, text: lines.join('\n'), source: 'user-info' };
  return { lines: [], text: '', source: 'none' };
}

/**
 * The saved default after an envelope is confirmed: an edited address
 * is remembered only when the user asked to keep it as the default;
 * otherwise the previous default stands. A blank edit never erases a
 * saved default.
 */
export function rememberReturnAddress(
  currentDefault: string,
  edited: string,
  remember: boolean,
): string {
  const next = cleanBlock(edited);
  if (remember && next) return next;
  return cleanBlock(currentDefault);
}

/** Named gaps that make a return address unusable on an envelope. */
export function returnAddressProblems(lines: string[]): string[] {
  const cleaned = lines.map(cleanLine).filter(Boolean);
  if (cleaned.length === 0) return ['missing-return-address'];
  if (cleaned.length === 1) return ['missing-address-lines'];
  return [];
}

/**
 * Document §8 Mailings: return-address default from user info.
 * Pure and junk-tolerant. Precedence mirrors the Envelopes dialog:
 * omit-return wins over everything, an explicitly entered return
 * address (including an intentionally blank one) wins over the
 * default, and only an absent explicit value falls back to the
 * user-info name + mailing address. Panel/settings wiring remains
 * separate checklist work; this engine only resolves the default.
 */

export interface MailingsUserInfo {
  name?: string;
  company?: string;
  /** Free-form mailing address, one line per line break. */
  address?: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export type ReturnAddressSource = 'omitted' | 'explicit' | 'user-info' | 'none';

export interface ReturnAddressResult {
  /** Resolved return address, lines joined with `\n`; '' when none/omitted. */
  address: string;
  lines: string[];
  source: ReturnAddressSource;
  /** Named problems, e.g. `no-return-address`, `missing-return-name`. */
  issues: string[];
}

const MAX_LINES = 8;
const MAX_LINE = 200;

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_LINE) : '';

const cleanLines = (value: unknown): string[] =>
  typeof value === 'string'
    ? value
        .split(/\r\n|\r|\n/)
        .map(clean)
        .filter(Boolean)
        .slice(0, MAX_LINES)
    : [];

/** Normalise persisted/imported user info; unknown keys are dropped. */
export function normalizeMailingsUserInfo(value: unknown): MailingsUserInfo {
  const raw = (value ?? {}) as Record<string, unknown>;
  const info: MailingsUserInfo = {};
  for (const key of [
    'name',
    'company',
    'street',
    'city',
    'state',
    'postalCode',
    'country',
  ] as const) {
    const cleaned = clean(raw[key]);
    if (cleaned) info[key] = cleaned;
  }
  const address = cleanLines(raw.address).join('\n');
  if (address) info.address = address;
  return info;
}

/**
 * The default return address from user info: name line, then the
 * free-form mailing address, or the structured fields when no
 * free-form address is set. The name is not repeated when the
 * address already starts with it.
 */
export function defaultReturnAddress(userInfo: unknown): ReturnAddressResult {
  const info = normalizeMailingsUserInfo(userInfo);
  const cityLine = [info.postalCode, info.city, info.state].filter(Boolean).join(' ');
  const body = info.address
    ? cleanLines(info.address)
    : [info.company, info.street, cityLine, info.country].filter((line): line is string => !!line);
  const lines = (
    info.name && body[0]?.toLowerCase() !== info.name.toLowerCase() ? [info.name, ...body] : body
  ).slice(0, MAX_LINES);
  const issues: string[] = [];
  if (lines.length === 0) issues.push('no-return-address');
  else if (!info.name) issues.push('missing-return-name');
  return {
    address: lines.join('\n'),
    lines,
    source: lines.length === 0 ? 'none' : 'user-info',
    issues,
  };
}

/**
 * Resolve the envelope/label return address. `omit` suppresses it
 * entirely; a provided `explicit` value (even blank, i.e. cleared by
 * the user) is used as entered and never silently replaced by the
 * default; `explicit: undefined` falls back to user info.
 */
export function resolveReturnAddress(options: {
  explicit?: string;
  omit?: boolean;
  userInfo?: unknown;
}): ReturnAddressResult {
  if (options.omit) return { address: '', lines: [], source: 'omitted', issues: [] };
  if (options.explicit !== undefined) {
    const lines = cleanLines(options.explicit);
    return {
      address: lines.join('\n'),
      lines,
      source: 'explicit',
      issues: lines.length === 0 ? ['no-return-address'] : [],
    };
  }
  return defaultReturnAddress(options.userInfo);
}

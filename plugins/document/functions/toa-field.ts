import type { AuthorityMark } from './references';

/**
 * TA / TOA field round-trip (Word parity §7 Table of Authorities):
 * parse and serialise the Word field instructions carried by
 * `w:instrText` / `w:fldSimple/@w:instr` in a .docx package —
 * `TA \l "Long citation" \s "Short" \c 1 \r Bookmark \b \i` (entry)
 * and `TOA \h \c 1 \p \f` (generated table) — and convert TA entries
 * to/from the editor's `authorityMark` ({ category, longCitation,
 * shortCitation }, references.ts).
 *
 * Switches (Word field reference). TA: `\l` long citation, `\s` short
 * citation, `\c` category number (1–16, order of the Mark Citation
 * category box), `\r Bookmark` page range, `\b`/`\i` bold/italic page
 * number; a bare quoted argument is the legacy long citation. TOA:
 * `\c` category (required), `\b Bookmark` collect only inside the
 * bookmark, `\e` entry/page separator, `\f` drop entry formatting,
 * `\g` page-range separator, `\h` category heading, `\l` page-list
 * separator, `\p` passim for 5+ references, `\s Identifier` sequence
 * number before the page, `\d` sequence/page separator (with `\s`).
 * Separators are at most five characters. Unknown or malformed
 * switches are named issues, never silently dropped: a field that
 * cannot round-trip exactly refuses (`field: null`).
 *
 * The editor mark is narrower than TA, so conversion names its losses:
 * `\r`/`\b`/`\i` have no mark attribute, and category numbers outside
 * the editor's named set survive only as `Category N` labels.
 * Word's default category numbering is not the editor list order:
 * 1 Cases, 2 Statutes, 3 Other Authorities, 4 Rules, 5 Treatises,
 * 7 Constitutional Provisions (6 Regulations and 8–16 are custom).
 */

export interface TaField {
  longCitation: string;
  shortCitation: string;
  /** `\c` category 1–16; 0 when absent (Word defaults to 1 Cases). */
  category: number;
  /** `\r` bookmark naming the page range; '' when absent. */
  rangeBookmark: string;
  boldPage: boolean;
  italicPage: boolean;
}

export interface ToaField {
  /** `\c` category 1–16; required, 0 only in a refused/normalised junk value. */
  category: number;
  /** `\b` collect only inside this bookmark; '' when absent. */
  bookmark: string;
  /** `\e` entry/page separator (≤5 chars); '' = tab leader default. */
  entrySeparator: string;
  /** `\f` remove entry formatting in the table. */
  stripFormatting: boolean;
  /** `\g` page-range separator (≤5 chars); '' = en dash default. */
  rangeSeparator: string;
  /** `\h` include the category heading. */
  includeHeading: boolean;
  /** `\l` page-list separator (≤5 chars); '' = ", " default. */
  pageSeparator: string;
  /** `\p` passim replaces 5+ page references. */
  passim: boolean;
  /** `\s` SEQ identifier shown before the page number; '' when absent. */
  sequenceId: string;
  /** `\d` sequence/page separator (≤5 chars); '' = hyphen default. */
  sequenceSeparator: string;
}

export interface TaParseResult {
  field: TaField | null;
  issues: string[];
}

export interface ToaParseResult {
  field: ToaField | null;
  issues: string[];
}

const MAX = 1000;
const str = (value: unknown, max = MAX): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const categoryOf = (value: unknown): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 16 ? value : 0;

export function normalizeTaField(value: unknown): TaField {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    longCitation: str(v.longCitation).trim(),
    shortCitation: str(v.shortCitation, 500).trim(),
    category: categoryOf(v.category),
    rangeBookmark: str(v.rangeBookmark, 255).trim(),
    boldPage: v.boldPage === true,
    italicPage: v.italicPage === true,
  };
}

export function normalizeToaField(value: unknown): ToaField {
  const v = (value ?? {}) as Record<string, unknown>;
  const sep = (key: string): string => str(v[key], 5);
  return {
    category: categoryOf(v.category),
    bookmark: str(v.bookmark, 255).trim(),
    entrySeparator: sep('entrySeparator'),
    stripFormatting: v.stripFormatting === true,
    rangeSeparator: sep('rangeSeparator'),
    includeHeading: v.includeHeading === true,
    pageSeparator: sep('pageSeparator'),
    passim: v.passim === true,
    sequenceId: str(v.sequenceId, 255).trim(),
    sequenceSeparator: sep('sequenceSeparator'),
  };
}

const quote = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Canonical TA serialisation; '' when there is no long citation to write. */
export function serializeTaField(value: unknown): string {
  const f = normalizeTaField(value);
  if (!f.longCitation) return '';
  const parts = ['TA', '\\l', quote(f.longCitation)];
  if (f.shortCitation) parts.push('\\s', quote(f.shortCitation));
  if (f.category) parts.push('\\c', String(f.category));
  if (f.rangeBookmark) parts.push('\\r', f.rangeBookmark);
  if (f.boldPage) parts.push('\\b');
  if (f.italicPage) parts.push('\\i');
  return parts.join(' ');
}

/** Canonical TOA serialisation; '' when the required `\c` is missing. */
export function serializeToaField(value: unknown): string {
  const f = normalizeToaField(value);
  if (!f.category) return '';
  const parts = ['TOA'];
  if (f.includeHeading) parts.push('\\h');
  parts.push('\\c', String(f.category));
  if (f.bookmark) parts.push('\\b', f.bookmark);
  if (f.entrySeparator) parts.push('\\e', quote(f.entrySeparator));
  if (f.stripFormatting) parts.push('\\f');
  if (f.rangeSeparator) parts.push('\\g', quote(f.rangeSeparator));
  if (f.pageSeparator) parts.push('\\l', quote(f.pageSeparator));
  if (f.passim) parts.push('\\p');
  if (f.sequenceId) parts.push('\\s', f.sequenceId);
  if (f.sequenceSeparator) parts.push('\\d', quote(f.sequenceSeparator));
  return parts.join(' ');
}

/** Named representability problems; empty means serialize→parse is exact. */
export function taFieldIssues(value: unknown): string[] {
  const f = normalizeTaField(value);
  const issues: string[] = [];
  if (!f.longCitation) issues.push('missing long citation');
  if (f.rangeBookmark && /\s/.test(f.rangeBookmark)) {
    issues.push(`range bookmark contains whitespace: ${f.rangeBookmark}`);
  }
  return issues;
}

export function toaFieldIssues(value: unknown): string[] {
  const f = normalizeToaField(value);
  const issues: string[] = [];
  if (!f.category) issues.push('missing \\c category');
  if (f.bookmark && /\s/.test(f.bookmark)) {
    issues.push(`bookmark contains whitespace: ${f.bookmark}`);
  }
  if (f.sequenceId && /\s/.test(f.sequenceId)) {
    issues.push(`sequence identifier contains whitespace: ${f.sequenceId}`);
  }
  if (f.sequenceSeparator && !f.sequenceId) {
    issues.push('\\d sequence separator without \\s identifier');
  }
  return issues;
}

interface Token {
  kind: 'word' | 'quoted' | 'switch';
  text: string;
}

function tokenize(instruction: string, issues: string[]): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i += 1;
    } else if (ch === '"') {
      let text = '';
      i += 1;
      let closed = false;
      while (i < instruction.length) {
        const c = instruction[i] as string;
        if (c === '\\' && i + 1 < instruction.length) {
          text += instruction[i + 1];
          i += 2;
        } else if (c === '"') {
          closed = true;
          i += 1;
          break;
        } else {
          text += c;
          i += 1;
        }
      }
      if (!closed) issues.push('unterminated quoted string');
      tokens.push({ kind: 'quoted', text });
    } else if (ch === '\\' && /[a-zA-Z]/.test(instruction[i + 1] ?? '')) {
      tokens.push({ kind: 'switch', text: (instruction[i + 1] as string).toLowerCase() });
      i += 2;
    } else {
      let text = '';
      while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
        text += instruction[i];
        i += 1;
      }
      tokens.push({ kind: 'word', text });
    }
  }
  return tokens;
}

interface SwitchSpec {
  arg: 'none' | 'text' | 'word' | 'category' | 'separator';
  apply: (arg: string) => void;
}

/** Validated switch argument, or null with a named issue recorded. */
function switchArgument(
  spec: SwitchSpec,
  sw: string,
  text: string,
  issues: string[],
): string | null {
  if (spec.arg === 'category') {
    const n = /^\d+$/.test(text.trim()) ? Number(text.trim()) : 0;
    if (n >= 1 && n <= 16) return String(n);
    issues.push(`\\c category must be 1-16: ${text}`);
    return null;
  }
  if (spec.arg === 'separator' && text.length > 5) {
    issues.push(`\\${sw} separator over five characters: ${text}`);
    return null;
  }
  if (spec.arg === 'word' && /\s/.test(text.trim())) {
    issues.push(`\\${sw} argument contains whitespace: ${text}`);
    return null;
  }
  return spec.arg === 'separator' ? text : text.trim();
}

/**
 * Shared switch walker: refuses by name on unknown/duplicate switches,
 * missing arguments, out-of-range categories and over-long separators.
 * A bare argument is handed to `positional` (TA legacy long citation);
 * without one it is an unexpected-argument issue.
 */
function parseField(
  instruction: unknown,
  name: 'TA' | 'TOA',
  specs: Record<string, SwitchSpec>,
  positional: ((text: string, issues: string[]) => void) | null,
): string[] {
  const issues: string[] = [];
  const raw = str(instruction, 4000).trim().replace(/^\{/, '').replace(/\}$/, '').trim();
  if (!raw) return ['empty field instruction'];
  const tokens = tokenize(raw, issues);
  const [head, ...rest] = tokens;
  if (head?.kind !== 'word' || head.text.toUpperCase() !== name) {
    return [`not a ${name} field: ${head?.text ?? ''}`];
  }
  const seen = new Set<string>();
  let i = 0;
  while (i < rest.length) {
    const token = rest[i] as Token;
    if (token.kind !== 'switch') {
      if (positional) positional(token.text, issues);
      else issues.push(`unexpected argument: ${token.text}`);
      i += 1;
      continue;
    }
    const sw = token.text;
    if (seen.has(sw)) issues.push(`duplicate switch \\${sw}`);
    seen.add(sw);
    const spec = specs[sw];
    const arg = rest[i + 1];
    if (!spec) {
      issues.push(`unknown switch \\${sw}`);
      if (arg && arg.kind !== 'switch') i += 1;
    } else if (spec.arg === 'none') {
      spec.apply('');
    } else if (!arg || arg.kind === 'switch') {
      issues.push(`switch \\${sw} missing its argument`);
    } else {
      i += 1;
      const value = switchArgument(spec, sw, arg.text, issues);
      if (value !== null) spec.apply(value);
    }
    i += 1;
  }
  return issues;
}

export function parseTaField(instruction: unknown): TaParseResult {
  const field = normalizeTaField(null);
  let positional = '';
  const issues = parseField(
    instruction,
    'TA',
    {
      l: {
        arg: 'text',
        apply: (a) => {
          field.longCitation = a;
        },
      },
      s: {
        arg: 'text',
        apply: (a) => {
          field.shortCitation = a;
        },
      },
      c: {
        arg: 'category',
        apply: (a) => {
          field.category = Number(a);
        },
      },
      r: {
        arg: 'word',
        apply: (a) => {
          field.rangeBookmark = a;
        },
      },
      b: {
        arg: 'none',
        apply: () => {
          field.boldPage = true;
        },
      },
      i: {
        arg: 'none',
        apply: () => {
          field.italicPage = true;
        },
      },
    },
    (text, iss) => {
      if (positional) iss.push(`unexpected argument: ${text}`);
      else positional = text.trim();
    },
  );
  if (positional) {
    if (field.longCitation) issues.push('long citation given both bare and with \\l');
    else field.longCitation = positional;
  }
  if (
    !field.longCitation &&
    !issues.some((x) => x.startsWith('not a TA') || x === 'empty field instruction')
  ) {
    issues.push('missing long citation');
  }
  return { field: issues.length ? null : field, issues };
}

export function parseToaField(instruction: unknown): ToaParseResult {
  const field = normalizeToaField(null);
  const issues = parseField(
    instruction,
    'TOA',
    {
      c: {
        arg: 'category',
        apply: (a) => {
          field.category = Number(a);
        },
      },
      b: {
        arg: 'word',
        apply: (a) => {
          field.bookmark = a;
        },
      },
      e: {
        arg: 'separator',
        apply: (a) => {
          field.entrySeparator = a;
        },
      },
      f: {
        arg: 'none',
        apply: () => {
          field.stripFormatting = true;
        },
      },
      g: {
        arg: 'separator',
        apply: (a) => {
          field.rangeSeparator = a;
        },
      },
      h: {
        arg: 'none',
        apply: () => {
          field.includeHeading = true;
        },
      },
      l: {
        arg: 'separator',
        apply: (a) => {
          field.pageSeparator = a;
        },
      },
      p: {
        arg: 'none',
        apply: () => {
          field.passim = true;
        },
      },
      s: {
        arg: 'word',
        apply: (a) => {
          field.sequenceId = a;
        },
      },
      d: {
        arg: 'separator',
        apply: (a) => {
          field.sequenceSeparator = a;
        },
      },
    },
    null,
  );
  if (
    !field.category &&
    !issues.some(
      (x) => x.startsWith('not a TOA') || x === 'empty field instruction' || x.includes('\\c'),
    )
  ) {
    issues.push('missing \\c category');
  }
  if (field.sequenceSeparator && !field.sequenceId) {
    issues.push('\\d sequence separator without \\s identifier');
  }
  return { field: issues.length ? null : field, issues };
}

export function parseTaFields(instructions: unknown[]): TaParseResult[] {
  return instructions.map((instruction) => parseTaField(instruction));
}

/** Word default category number → editor category name (see header). */
const CATEGORY_NAMES: Record<number, string> = {
  1: 'Cases',
  2: 'Statutes',
  3: 'Other Authorities',
  4: 'Rules',
  5: 'Treatises',
  7: 'Constitutional Provisions',
};

export function taFieldToAuthorityMark(value: unknown): {
  mark: AuthorityMark;
  losses: string[];
} {
  const f = normalizeTaField(value);
  const losses: string[] = [];
  const category = f.category ? (CATEGORY_NAMES[f.category] ?? `Category ${f.category}`) : 'Cases';
  if (f.category && !CATEGORY_NAMES[f.category]) {
    losses.push(`\\c category ${f.category} has no editor name, kept as label`);
  }
  if (f.rangeBookmark) losses.push(`\\r bookmark name lost: ${f.rangeBookmark}`);
  if (f.boldPage) losses.push('\\b bold page number has no mark attribute');
  if (f.italicPage) losses.push('\\i italic page number has no mark attribute');
  return {
    mark: { category, longCitation: f.longCitation, shortCitation: f.shortCitation },
    losses,
  };
}

export function authorityMarkToTaField(mark: Partial<AuthorityMark>): {
  field: TaField;
  losses: string[];
} {
  const losses: string[] = [];
  const name = str(mark.category, 200).trim() || 'Cases';
  const numbered = /^Category (\d+)$/.exec(name);
  let category = 0;
  for (const [num, label] of Object.entries(CATEGORY_NAMES)) {
    if (label === name) category = Number(num);
  }
  if (!category && numbered) category = categoryOf(Number(numbered[1]));
  if (!category) losses.push(`category has no Word \\c number, omitted: ${name}`);
  return {
    field: normalizeTaField({
      longCitation: mark.longCitation,
      shortCitation: mark.shortCitation,
      category,
    }),
    losses,
  };
}

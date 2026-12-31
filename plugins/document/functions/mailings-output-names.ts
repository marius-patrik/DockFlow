/**
 * Document §8 Mailings: merge output naming / split-to-files plan.
 * Pure and junk-tolerant. When a merge is finished into individual
 * files (one document/PDF/text/HTML file per record, or one email
 * attachment per recipient), every record needs a deterministic,
 * filesystem-safe, collision-free file name. This engine turns a
 * naming pattern such as "{LastName}-{FirstName}-{RecordNumber:3}"
 * plus the recipient table into that plan; writing the files stays
 * with the caller. Unknown pattern fields, empty results, reserved
 * Windows names, over-long names and collisions are reported by
 * name in `issues`, never silently dropped.
 */

import { normalizeRecipientTable, type RecipientTable } from './mailings';

export type MergeOutputKind = 'document' | 'pdf' | 'text' | 'html' | 'email-attachment';

export const MERGE_OUTPUT_EXTENSIONS: Record<MergeOutputKind, string> = {
  document: 'docx',
  pdf: 'pdf',
  text: 'txt',
  html: 'html',
  'email-attachment': 'pdf',
};

export const DEFAULT_OUTPUT_NAME_PATTERN = '{LastName}-{FirstName}';

/** Built-in pattern tokens, resolved without a recipient field. */
export const OUTPUT_NAME_BUILTINS = ['RecordNumber', 'MergeSequence', 'Date'] as const;

const MAX_STEM_LENGTH = 120;
const RESERVED_STEMS = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  ...Array.from({ length: 9 }, (_, i) => `com${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `lpt${i + 1}`),
]);

export interface OutputNameIssue {
  code:
    | 'empty-pattern'
    | 'unknown-field'
    | 'empty-name'
    | 'reserved-name'
    | 'name-truncated'
    | 'collision-renamed';
  /** Recipient index the issue belongs to, when record-specific. */
  index?: number;
  /** Pattern field the issue belongs to, when field-specific. */
  field?: string;
  detail: string;
}

export interface PlannedOutputFile {
  /** Index into the recipient table. */
  index: number;
  /** 1-based position in the table (Word's Merge Record #). */
  recordNumber: number;
  /** 1-based position among the files actually produced. */
  sequence: number;
  stem: string;
  extension: string;
  fileName: string;
  /** True when a " (n)" suffix was added to avoid a collision. */
  renamedForCollision: boolean;
}

export interface MergeOutputNamePlan {
  pattern: string;
  kind: MergeOutputKind;
  extension: string;
  files: PlannedOutputFile[];
  issues: OutputNameIssue[];
}

export interface MergeOutputNameOptions {
  pattern?: string;
  kind?: MergeOutputKind;
  /** Overrides the extension implied by `kind` (leading dot optional). */
  extension?: string;
  /** Value for the {Date} token, e.g. "2026-12-30". Empty when unset. */
  date?: string;
  /** Also plan files for recipients excluded from the merge. */
  includeExcluded?: boolean;
  /** Names already taken (e.g. in the target folder), any case. */
  existingNames?: readonly string[];
  maxStemLength?: number;
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/**
 * Make one file-name stem safe on Windows/macOS/Linux: illegal and
 * control characters become "-", whitespace collapses, leading and
 * trailing dots/spaces are stripped, reserved device names gain a
 * trailing "_", and the stem is capped at `maxLength` characters.
 */
export function sanitizeFileNameStem(
  value: string,
  maxLength = MAX_STEM_LENGTH,
): { stem: string; reserved: boolean; truncated: boolean } {
  // Illegal file-name characters and C0/DEL controls become "-"
  // (controls by code point, so none sits in a regex literal).
  let stem = [...value.replace(/[<>:"/\\|?*]/g, '-')]
    .map((char) => (char.charCodeAt(0) <= 0x1f || char.charCodeAt(0) === 0x7f ? '-' : char))
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[\s.-]+|[\s.-]+$/g, '');
  let truncated = false;
  const cap = Math.max(1, Math.floor(maxLength) || MAX_STEM_LENGTH);
  if (stem.length > cap) {
    stem = stem.slice(0, cap).replace(/[\s.-]+$/g, '');
    truncated = true;
  }
  const reserved = RESERVED_STEMS.has(stem.toLowerCase());
  if (reserved) stem = `${stem}_`;
  return { stem, reserved, truncated };
}

interface PatternToken {
  raw: string;
  name: string;
  /** Zero-pad width from "{RecordNumber:3}", when given. */
  pad?: number;
}

function patternTokens(pattern: string): PatternToken[] {
  const tokens: PatternToken[] = [];
  for (const match of pattern.matchAll(/\{([^{}]+)\}/g)) {
    const inner = (match[1] ?? '').trim();
    const padMatch = /^(.+?):(\d{1,2})$/.exec(inner);
    tokens.push({
      raw: match[0],
      name: (padMatch?.[1] ?? inner).trim(),
      ...(padMatch ? { pad: Number(padMatch[2]) } : {}),
    });
  }
  return tokens;
}

/** Field/builtin names a pattern references, in first-use order. */
export function outputNamePatternFields(pattern: string): string[] {
  return [...new Set(patternTokens(pattern).map((token) => token.name))];
}

function resolveToken(
  token: PatternToken,
  record: Record<string, string>,
  fieldsByFold: Map<string, string>,
  builtins: Record<string, string>,
): string {
  const builtin = builtins[fold(token.name)];
  const field = fieldsByFold.get(fold(token.name));
  const value = builtin ?? (field ? (record[field] ?? '') : '');
  return token.pad && /^\d+$/.test(value) ? value.padStart(token.pad, '0') : value;
}

/**
 * Plan one output file name per merged record. Deterministic: the
 * same table, pattern and options always yield the same plan, and
 * collisions (including against `existingNames`, compared
 * case-insensitively) are resolved with " (2)", " (3)", … suffixes
 * in record order.
 */
export function planMergeOutputNames(
  table: RecipientTable | unknown,
  options: MergeOutputNameOptions = {},
): MergeOutputNamePlan {
  const recipients = normalizeRecipientTable(table);
  const kind: MergeOutputKind =
    options.kind && options.kind in MERGE_OUTPUT_EXTENSIONS ? options.kind : 'document';
  const extension =
    (options.extension ?? '').replace(/^\.+/, '').replace(/[^a-z0-9]/gi, '') ||
    MERGE_OUTPUT_EXTENSIONS[kind];
  const issues: OutputNameIssue[] = [];

  let pattern = typeof options.pattern === 'string' ? options.pattern.trim() : '';
  if (!pattern) {
    pattern = DEFAULT_OUTPUT_NAME_PATTERN;
    issues.push({
      code: 'empty-pattern',
      detail: `No naming pattern given; using "${DEFAULT_OUTPUT_NAME_PATTERN}".`,
    });
  }

  const fieldsByFold = new Map(recipients.fields.map((field) => [fold(field), field]));
  const builtinFolds = new Set(OUTPUT_NAME_BUILTINS.map(fold));
  for (const name of outputNamePatternFields(pattern)) {
    if (!builtinFolds.has(fold(name)) && !fieldsByFold.has(fold(name))) {
      issues.push({
        code: 'unknown-field',
        field: name,
        detail: `Pattern field "${name}" is not a recipient field or built-in; it renders empty.`,
      });
    }
  }

  const taken = new Set((options.existingNames ?? []).map((name) => String(name).toLowerCase()));
  const files: PlannedOutputFile[] = [];
  const tokens = patternTokens(pattern);

  recipients.records.forEach((record, index) => {
    if (!options.includeExcluded && recipients.included[index] === false) return;
    const sequence = files.length + 1;
    const builtins: Record<string, string> = {
      [fold('RecordNumber')]: String(index + 1),
      [fold('MergeSequence')]: String(sequence),
      [fold('Date')]: typeof options.date === 'string' ? options.date : '',
    };
    let rendered = pattern;
    for (const token of tokens) {
      rendered = rendered
        .split(token.raw)
        .join(resolveToken(token, record, fieldsByFold, builtins));
    }
    const {
      stem: safeStem,
      reserved,
      truncated,
    } = sanitizeFileNameStem(rendered, options.maxStemLength);
    let stem = safeStem;
    if (!stem) {
      stem = `record-${index + 1}`;
      issues.push({
        code: 'empty-name',
        index,
        detail: `Pattern rendered empty for record ${index + 1}; using "${stem}".`,
      });
    }
    if (reserved) {
      issues.push({
        code: 'reserved-name',
        index,
        detail: `"${stem.slice(0, -1)}" is a reserved device name; renamed to "${stem}".`,
      });
    }
    if (truncated) {
      issues.push({
        code: 'name-truncated',
        index,
        detail: `Name for record ${index + 1} exceeded the length cap and was truncated.`,
      });
    }

    let fileName = `${stem}.${extension}`;
    let renamedForCollision = false;
    for (let n = 2; taken.has(fileName.toLowerCase()); n += 1) {
      fileName = `${stem} (${n}).${extension}`;
      renamedForCollision = true;
    }
    if (renamedForCollision) {
      issues.push({
        code: 'collision-renamed',
        index,
        detail: `"${stem}.${extension}" was already taken; using "${fileName}".`,
      });
    }
    taken.add(fileName.toLowerCase());
    files.push({
      index,
      recordNumber: index + 1,
      sequence,
      stem: fileName.slice(0, -(extension.length + 1)),
      extension,
      fileName,
      renamedForCollision,
    });
  });

  return { pattern, kind, extension, files, issues };
}

export function mailingsOutputNamesCatalogue() {
  return {
    kinds: Object.keys(MERGE_OUTPUT_EXTENSIONS) as MergeOutputKind[],
    extensions: { ...MERGE_OUTPUT_EXTENSIONS },
    builtins: [...OUTPUT_NAME_BUILTINS],
    defaultPattern: DEFAULT_OUTPUT_NAME_PATTERN,
    maxStemLength: MAX_STEM_LENGTH,
    reservedStems: [...RESERVED_STEMS],
  };
}

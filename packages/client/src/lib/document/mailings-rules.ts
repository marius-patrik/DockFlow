/**
 * Document §8 Mailings rules completion engine.
 *
 * `mailings.ts` already renders merge fields, If…Then…Else (equality
 * only), Merge Record # and Skip Record If for one record at a time.
 * This engine adds the remaining Word rules as a sequential run over
 * the included records, because Next Record / Merge Sequence # only
 * mean anything across documents:
 *
 *   {{Ask Bookmark "Prompt" "Default" once}}  prompt, store in bookmark
 *   {{FillIn "Prompt" "Default"}}             prompt, insert the answer
 *   {{Set Bookmark "text with «Field»"}}      set bookmark from a template
 *   {{Ref Bookmark}}                          insert a bookmark value
 *   {{NextRecord}}                            continue with the next record
 *   {{NextRecordIf Field op value}}           advance only if condition
 *   {{SkipIf Field op value}}                 discard this document
 *   {{#if Field op value}}…{{else}}…{{/if}}   conditional text
 *   {{MergeRecord}}  source record number (index + 1, gaps for excluded)
 *   {{MergeSequence}} produced-document number (skipped docs don't count)
 *
 * Condition operators: = <> != > < >= <= contains blank not-blank.
 * Ordering (and equality of two numbers) compares numerically when
 * both sides parse as numbers; text equality folds case/diacritics,
 * matching `renderMerge`. Answers come from the caller (a map keyed
 * by bookmark then prompt for Ask, by prompt for FillIn, or a
 * function); a missing answer falls back to the rule's default, and
 * to '' plus a named `missing-answer` issue when there is none.
 * Bookmarks persist across documents in one run. Next Record past
 * the last included record renders remaining fields empty and
 * reports `next-record-exhausted` instead of wrapping or repeating.
 * Unknown fields/bookmarks and malformed rules are named issues,
 * never silent blanks. Pure: prompt UI and ribbon wiring remain.
 */
import {
  addressBlock,
  greetingLine,
  matchFields,
  normalizeRecipientTable,
  type RecipientTable,
} from './mailings';

export type MailingRuleKind =
  | 'ask'
  | 'fill-in'
  | 'if-then-else'
  | 'merge-record'
  | 'merge-sequence'
  | 'next-record'
  | 'next-record-if'
  | 'set-bookmark'
  | 'skip-record-if';

export interface MailingRuleInfo {
  kind: MailingRuleKind;
  label: string;
  token: string;
  description: string;
}

/** Insert-rule catalogue for the Mailings ribbon menu. */
export const MAILING_RULES: MailingRuleInfo[] = [
  {
    kind: 'ask',
    label: 'Ask',
    token: '{{Ask Bookmark "Prompt" "Default"}}',
    description: 'Prompt during the merge and store the answer in a bookmark.',
  },
  {
    kind: 'fill-in',
    label: 'Fill-in',
    token: '{{FillIn "Prompt" "Default"}}',
    description: 'Prompt during the merge and insert the answer here.',
  },
  {
    kind: 'if-then-else',
    label: 'If…Then…Else',
    token: '{{#if Field=value}}then{{else}}else{{/if}}',
    description: 'Insert text depending on a field comparison.',
  },
  {
    kind: 'merge-record',
    label: 'Merge Record #',
    token: '{{MergeRecord}}',
    description: 'Record number in the data source.',
  },
  {
    kind: 'merge-sequence',
    label: 'Merge Sequence #',
    token: '{{MergeSequence}}',
    description: 'Number of the merged document in this run.',
  },
  {
    kind: 'next-record',
    label: 'Next Record',
    token: '{{NextRecord}}',
    description: 'Continue this document with the next record.',
  },
  {
    kind: 'next-record-if',
    label: 'Next Record If',
    token: '{{NextRecordIf Field=value}}',
    description: 'Continue with the next record only if the condition holds.',
  },
  {
    kind: 'set-bookmark',
    label: 'Set Bookmark',
    token: '{{Set Bookmark "«Field»"}}',
    description: 'Store rendered text in a bookmark for {{Ref Bookmark}}.',
  },
  {
    kind: 'skip-record-if',
    label: 'Skip Record If',
    token: '{{SkipIf Field=value}}',
    description: 'Discard this document if the condition holds.',
  },
];

export type RuleOperator =
  '=' | '<>' | '>' | '<' | '>=' | '<=' | 'contains' | 'blank' | 'not-blank';

export interface RuleCondition {
  field: string;
  operator: RuleOperator;
  value: string;
}

export interface ParsedRule {
  kind: MailingRuleKind | 'ref' | 'field' | 'unknown';
  raw: string;
  bookmark?: string;
  prompt?: string;
  defaultValue?: string;
  once?: boolean;
  condition?: RuleCondition;
  field?: string;
}

export interface RuleIssue {
  code:
    | 'malformed-rule'
    | 'unknown-field'
    | 'unknown-bookmark'
    | 'missing-answer'
    | 'next-record-exhausted';
  detail: string;
  /** Source record index, when the issue happened during a run. */
  index?: number;
}

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

const unquote = (value: string) => {
  const trimmed = value.trim();
  return trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1)
    : trimmed;
};

/** Split a rule body into bare words and "quoted strings". */
function tokenize(body: string): string[] {
  const out: string[] = [];
  const pattern = /"([^"]*)"|(\S+)/g;
  for (let match = pattern.exec(body); match; match = pattern.exec(body))
    out.push(match[1] ?? (match[2] as string));
  return out;
}

export function parseRuleCondition(text: string): RuleCondition | null {
  const trimmed = text.trim();
  const wordOp = trimmed.match(/^(.+?)\s+(contains|not-blank|blank)(?:\s+(.+))?$/i);
  if (wordOp) {
    const operator = (wordOp[2] as string).toLowerCase() as RuleOperator;
    if ((operator === 'blank' || operator === 'not-blank') && wordOp[3]) return null;
    if (operator === 'contains' && !wordOp[3]) return null;
    return { field: (wordOp[1] as string).trim(), operator, value: unquote(wordOp[3] ?? '') };
  }
  const symbolOp = trimmed.match(/^([^=<>!]+?)\s*(>=|<=|<>|!=|=|>|<)\s*(.*)$/);
  if (!symbolOp) return null;
  const operator = (symbolOp[2] === '!=' ? '<>' : symbolOp[2]) as RuleOperator;
  return {
    field: (symbolOp[1] as string).trim(),
    operator,
    value: unquote(symbolOp[3] as string),
  };
}

export function evaluateRuleCondition(
  condition: RuleCondition,
  record: Record<string, string>,
): boolean {
  const key = Object.keys(record).find((k) => fold(k) === fold(condition.field));
  const actual = (key ? (record[key] as string) : '').trim();
  const expected = condition.value.trim();
  if (condition.operator === 'blank') return actual === '';
  if (condition.operator === 'not-blank') return actual !== '';
  if (condition.operator === 'contains') return fold(actual).includes(fold(expected));
  const a = Number(actual.replace(',', '.'));
  const b = Number(expected.replace(',', '.'));
  const numeric = actual !== '' && expected !== '' && Number.isFinite(a) && Number.isFinite(b);
  switch (condition.operator) {
    case '=':
      return numeric ? a === b : fold(actual) === fold(expected);
    case '<>':
      return numeric ? a !== b : fold(actual) !== fold(expected);
    case '>':
      return numeric ? a > b : fold(actual) > fold(expected);
    case '<':
      return numeric ? a < b : fold(actual) < fold(expected);
    case '>=':
      return numeric ? a >= b : fold(actual) >= fold(expected);
    case '<=':
      return numeric ? a <= b : fold(actual) <= fold(expected);
    default:
      return false;
  }
}

/** Parse one `{{…}}` body (without braces). Never throws. */
export function parseMailingRule(body: string): ParsedRule {
  const raw = body.trim();
  const head = raw.match(/^(\S+)(?:\s+([\s\S]*))?$/) ?? [];
  const name = fold(head[1] ?? '');
  const rest = (head[2] ?? '').trim();
  switch (name) {
    case 'ask': {
      const parts = tokenize(rest);
      if (!parts[0]) return { kind: 'unknown', raw };
      const once = parts.some((p) => fold(p) === 'once');
      const args = parts.filter((p) => fold(p) !== 'once');
      return {
        kind: 'ask',
        raw,
        bookmark: args[0],
        prompt: args[1] ?? '',
        defaultValue: args[2],
        once,
      };
    }
    case 'fillin': {
      const parts = tokenize(rest);
      return { kind: 'fill-in', raw, prompt: parts[0] ?? '', defaultValue: parts[1] };
    }
    case 'set': {
      const parts = tokenize(rest);
      if (!parts[0] || parts.length < 2) return { kind: 'unknown', raw };
      return {
        kind: 'set-bookmark',
        raw,
        bookmark: parts[0],
        defaultValue: parts.slice(1).join(' '),
      };
    }
    case 'ref': {
      const parts = tokenize(rest);
      return parts[0] ? { kind: 'ref', raw, bookmark: parts[0] } : { kind: 'unknown', raw };
    }
    case 'mergerecord':
      return rest ? { kind: 'unknown', raw } : { kind: 'merge-record', raw };
    case 'mergesequence':
      return rest ? { kind: 'unknown', raw } : { kind: 'merge-sequence', raw };
    case 'nextrecord':
      return rest ? { kind: 'unknown', raw } : { kind: 'next-record', raw };
    case 'nextrecordif': {
      const condition = parseRuleCondition(rest);
      return condition ? { kind: 'next-record-if', raw, condition } : { kind: 'unknown', raw };
    }
    case 'skipif':
    case 'skiprecordif': {
      const condition = parseRuleCondition(rest);
      return condition ? { kind: 'skip-record-if', raw, condition } : { kind: 'unknown', raw };
    }
    case 'addressblock':
    case 'greetingline':
      return { kind: 'field', raw, field: head[1] };
    default:
      // A bare name is a merge field; anything else is malformed.
      return rest ? { kind: 'unknown', raw } : { kind: 'field', raw, field: head[1] };
  }
}

/** Every rule/field token in a template, in order, for validation/UI. */
export function listMailingRules(template: string): ParsedRule[] {
  const rules: ParsedRule[] = [];
  const pattern = /\{\{#if\s+([^}]+)\}\}|«([^»]+)»|\{\{([^}]+)\}\}/g;
  for (let match = pattern.exec(template); match; match = pattern.exec(template)) {
    if (match[1] !== undefined) {
      const condition = parseRuleCondition(match[1]);
      rules.push(
        condition
          ? { kind: 'if-then-else', raw: match[1].trim(), condition }
          : { kind: 'unknown', raw: match[1].trim() },
      );
    } else if (match[2] !== undefined) {
      rules.push({ kind: 'field', raw: match[2].trim(), field: match[2].trim() });
    } else {
      rules.push(parseMailingRule(match[3] as string));
    }
  }
  return rules;
}

/** Static checks against a field list, without running the merge. */
export function validateMailingRules(template: string, fields: string[]): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const knownField = (field: string) => fields.some((f) => fold(f) === fold(field));
  const rules = listMailingRules(template);
  const bookmarks = new Set(
    rules
      .filter((r) => r.kind === 'ask' || r.kind === 'set-bookmark')
      .map((r) => fold(r.bookmark ?? '')),
  );
  for (const rule of rules) {
    if (rule.kind === 'unknown') issues.push({ code: 'malformed-rule', detail: rule.raw });
    else if (rule.kind === 'field' && rule.field && !knownField(rule.field))
      issues.push({ code: 'unknown-field', detail: rule.field });
    else if (rule.condition && !knownField(rule.condition.field))
      issues.push({ code: 'unknown-field', detail: rule.condition.field });
    else if (rule.kind === 'ref' && !bookmarks.has(fold(rule.bookmark ?? '')))
      issues.push({ code: 'unknown-bookmark', detail: rule.bookmark ?? '' });
  }
  return issues;
}

export interface PromptEvent {
  kind: 'ask' | 'fill-in';
  bookmark?: string;
  prompt: string;
  answer: string;
  source: 'answer' | 'default' | 'missing';
  index: number;
}

export interface RulesMergeResult {
  documents: { index: number; sequence: number; text: string }[];
  skipped: number[];
  prompts: PromptEvent[];
  bookmarks: Record<string, string>;
  issues: RuleIssue[];
}

export interface RulesMergeOptions {
  answers?: Record<string, string> | ((prompt: string, bookmark?: string) => string | undefined);
}

interface RunState {
  table: RecipientTable;
  included: number[];
  pos: number;
  exhausted: boolean;
  skip: boolean;
  sequence: number;
  mapping: Record<string, string | null>;
  bookmarks: Map<string, string>;
  askOnce: Map<string, string>;
  prompts: PromptEvent[];
  issues: RuleIssue[];
  answers: RulesMergeOptions['answers'];
}

const currentIndex = (state: RunState) => state.included[state.pos] ?? -1;
const currentRecord = (state: RunState): Record<string, string> =>
  state.exhausted ? {} : (state.table.records[currentIndex(state)] ?? {});

function issue(state: RunState, code: RuleIssue['code'], detail: string) {
  const index = currentIndex(state);
  if (!state.issues.some((i) => i.code === code && i.detail === detail && i.index === index))
    state.issues.push({ code, detail, index });
}

function advance(state: RunState) {
  if (state.pos + 1 < state.included.length) state.pos++;
  else if (!state.exhausted) {
    state.exhausted = true;
    issue(state, 'next-record-exhausted', 'NextRecord');
  }
}

function resolveAnswer(
  state: RunState,
  kind: 'ask' | 'fill-in',
  prompt: string,
  defaultValue: string | undefined,
  bookmark?: string,
): string {
  const supplied =
    typeof state.answers === 'function'
      ? state.answers(prompt, bookmark)
      : ((bookmark ? state.answers?.[bookmark] : undefined) ?? state.answers?.[prompt]);
  const answer = supplied ?? defaultValue ?? '';
  const source =
    supplied !== undefined ? 'answer' : defaultValue !== undefined ? 'default' : 'missing';
  if (source === 'missing') issue(state, 'missing-answer', prompt || bookmark || kind);
  state.prompts.push({ kind, bookmark, prompt, answer, source, index: currentIndex(state) });
  return answer;
}

function fieldValue(state: RunState, field: string): string {
  const record = currentRecord(state);
  if (fold(field) === 'addressblock') return addressBlock(record, state.mapping);
  if (fold(field) === 'greetingline') return greetingLine(record, state.mapping);
  const key = Object.keys(record).find((k) => fold(k) === fold(field));
  if (key === undefined) {
    if (!state.table.fields.some((f) => fold(f) === fold(field)))
      issue(state, 'unknown-field', field);
    return '';
  }
  return record[key] as string;
}

function renderRule(state: RunState, rule: ParsedRule): string {
  switch (rule.kind) {
    case 'field':
      return fieldValue(state, rule.field ?? '');
    case 'merge-record':
      return state.exhausted ? '' : String(currentIndex(state) + 1);
    case 'merge-sequence':
      return String(state.sequence);
    case 'next-record':
      advance(state);
      return '';
    case 'next-record-if':
      if (rule.condition && evaluateRuleCondition(rule.condition, currentRecord(state)))
        advance(state);
      return '';
    case 'skip-record-if':
      if (rule.condition && evaluateRuleCondition(rule.condition, currentRecord(state)))
        state.skip = true;
      return '';
    case 'ask': {
      const bookmark = rule.bookmark as string;
      const cached = rule.once ? state.askOnce.get(fold(bookmark)) : undefined;
      const answer =
        cached ?? resolveAnswer(state, 'ask', rule.prompt ?? '', rule.defaultValue, bookmark);
      if (rule.once) state.askOnce.set(fold(bookmark), answer);
      state.bookmarks.set(bookmark, answer);
      return '';
    }
    case 'fill-in':
      return resolveAnswer(state, 'fill-in', rule.prompt ?? '', rule.defaultValue);
    case 'set-bookmark':
      state.bookmarks.set(rule.bookmark as string, renderSegment(state, rule.defaultValue ?? ''));
      return '';
    case 'ref': {
      const key = [...state.bookmarks.keys()].find((k) => fold(k) === fold(rule.bookmark ?? ''));
      if (key === undefined) {
        issue(state, 'unknown-bookmark', rule.bookmark ?? '');
        return '';
      }
      return state.bookmarks.get(key) as string;
    }
    default:
      issue(state, 'malformed-rule', rule.raw);
      return '';
  }
}

function renderSegment(state: RunState, template: string): string {
  let out = '';
  let rest = template;
  while (rest) {
    const ifMatch = rest.match(
      /\{\{#if\s+([^}]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/,
    );
    const tokenMatch = rest.match(/«([^»]+)»|\{\{([^}]+)\}\}/);
    if (!tokenMatch) return out + rest;
    const tokenAt = tokenMatch.index ?? 0;
    if (ifMatch && (ifMatch.index ?? 0) === tokenAt) {
      out += rest.slice(0, tokenAt);
      const condition = parseRuleCondition(ifMatch[1] as string);
      if (!condition) issue(state, 'malformed-rule', (ifMatch[1] as string).trim());
      const branch =
        condition && evaluateRuleCondition(condition, currentRecord(state))
          ? (ifMatch[2] as string)
          : (ifMatch[3] ?? '');
      out += renderSegment(state, branch);
      rest = rest.slice(tokenAt + ifMatch[0].length);
    } else {
      out += rest.slice(0, tokenAt);
      const body =
        tokenMatch[1] !== undefined ? (tokenMatch[1] as string) : (tokenMatch[2] as string);
      out +=
        tokenMatch[1] !== undefined
          ? fieldValue(state, body.trim())
          : renderRule(state, parseMailingRule(body));
      rest = rest.slice(tokenAt + tokenMatch[0].length);
    }
    if (state.skip) return out;
  }
  return out;
}

/**
 * Run a rules template over the included records. Each document
 * starts at the cursor; Next Record moves the cursor mid-document,
 * and the following document starts after wherever the cursor ended
 * (so label-style templates consume several records per document).
 */
export function runMailingRules(
  template: string,
  table: RecipientTable,
  options: RulesMergeOptions = {},
): RulesMergeResult {
  const normalized = normalizeRecipientTable(table);
  const state: RunState = {
    table: normalized,
    included: normalized.records.map((_, i) => i).filter((i) => normalized.included[i]),
    pos: 0,
    exhausted: false,
    skip: false,
    sequence: 1,
    mapping: matchFields(normalized.fields),
    bookmarks: new Map(),
    askOnce: new Map(),
    prompts: [],
    issues: [],
    answers: options.answers,
  };
  const documents: RulesMergeResult['documents'] = [];
  const skipped: number[] = [];
  while (state.pos < state.included.length && !state.exhausted) {
    const start = currentIndex(state);
    state.skip = false;
    state.sequence = documents.length + 1;
    const text = renderSegment(state, template);
    if (state.skip) skipped.push(start);
    else documents.push({ index: start, sequence: state.sequence, text });
    state.pos++;
  }
  return {
    documents,
    skipped,
    prompts: state.prompts,
    bookmarks: Object.fromEntries(state.bookmarks),
    issues: state.issues,
  };
}

export interface MergePrompt {
  kind: 'ask' | 'fill-in';
  bookmark?: string;
  prompt: string;
  defaultValue?: string;
  once?: boolean;
}

/** Ask/Fill-in prompts a template will raise, in first-use order. */
export function collectMergePrompts(template: string): MergePrompt[] {
  return listMailingRules(template)
    .filter((rule) => rule.kind === 'ask' || rule.kind === 'fill-in')
    .map((rule) => ({
      kind: rule.kind as 'ask' | 'fill-in',
      bookmark: rule.bookmark,
      prompt: rule.prompt ?? '',
      defaultValue: rule.defaultValue,
      once: rule.once,
    }));
}

/**
 * Run a rules merge with pre-collected answers: `answers` keyed by
 * Ask bookmark (or prompt), `fillIns` keyed by Fill-in prompt —
 * an array value is consumed one answer per prompt occurrence.
 */
export function runMergeWithRules(
  template: string,
  table: RecipientTable,
  options: {
    answers?: Record<string, string>;
    fillIns?: Record<string, string | string[]>;
  } = {},
): RulesMergeResult {
  const queues = new Map<string, string[]>();
  for (const [prompt, value] of Object.entries(options.fillIns ?? {}))
    queues.set(prompt, Array.isArray(value) ? [...value] : [value]);
  return runMailingRules(template, table, {
    answers: (prompt, bookmark) => {
      if (bookmark) return options.answers?.[bookmark] ?? options.answers?.[prompt];
      const queue = queues.get(prompt);
      if (queue && queue.length > 0) return queue.shift();
      return options.answers?.[prompt];
    },
  });
}

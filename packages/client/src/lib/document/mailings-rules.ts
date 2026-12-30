/**
 * Document §8 Mailings rules completion
 * (.agents/notes/requirements/document-mailings.md): the stateful
 * Word rules the stateless `renderMerge` cannot express — Ask,
 * Fill-in, Set Bookmark / Ref, Merge Sequence #, Next Record and
 * Next Record If — layered over `renderMerge` (fields, AddressBlock,
 * GreetingLine, If…Then…Else, Skip Record If, Merge Record #).
 *
 * Template syntax (same `{{…}}` family as the existing rules):
 * - `{{Ask Bookmark "Prompt text" default="…"}}` — prompted once
 *   before the merge; sets the bookmark, inserts nothing.
 * - `{{FillIn "Prompt text" default="…"}}` — prompted once per
 *   merged document; inserts the answer.
 * - `{{Set Bookmark "value with «Field»"}}` — sets the bookmark
 *   (value rendered against the current record), inserts nothing.
 * - `{{Ref Bookmark}}` — inserts the bookmark's current value.
 * - `{{MergeSequence}}` — 1-based count of documents produced so
 *   far in this merge (skipped records do not increment it), unlike
 *   `{{MergeRecord}}` which numbers included records.
 * - `{{Next}}` / `{{NextRecord}}` — the rest of this document
 *   renders against the next included record, which is consumed
 *   (labels/directory style); past the last record the rest renders
 *   blank.
 * - `{{NextIf Field=value}}` — like Next, but only advances when
 *   the comparison holds for the record current at that point;
 *   otherwise the following record starts a new document as usual.
 *
 * Pure and junk-tolerant: answers are plain maps (the caller owns
 * prompting — panel dialog or server caller), missing answers fall
 * back to the declared default, then to empty with the prompt named
 * in `unanswered`. No mail transport, no profile special cases.
 */
import {
  matchFields,
  type RecipientIssue,
  type RecipientTable,
  renderMerge,
  validateRecipients,
} from './mailings';

export interface MergePrompt {
  kind: 'ask' | 'fill-in';
  /** Ask only: bookmark the answer is stored under. */
  bookmark: string | null;
  prompt: string;
  defaultValue: string;
}

export interface MergeWithRulesOptions {
  /** Ask answers, keyed by bookmark name (or prompt text). */
  answers?: Record<string, string>;
  /**
   * Fill-in answers keyed by prompt text: a string applies to every
   * document, an array is indexed by document attempt (0-based, in
   * merge order, skipped documents included in the count).
   */
  fillIns?: Record<string, string | string[]>;
}

export interface MergeWithRulesResult {
  documents: { index: number; text: string }[];
  skipped: number[];
  issues: RecipientIssue[];
  /** Final bookmark values after the merge (Ask + Set). */
  bookmarks: Record<string, string>;
  /** Prompts the caller should collect before merging. */
  prompts: MergePrompt[];
  /** Prompt texts with neither an answer nor a default. */
  unanswered: string[];
}

const ASK_RE = /\{\{Ask\s+([A-Za-z_][\w-]*)\s*(?:"([^"]*)")?\s*(?:default="([^"]*)")?\s*\}\}/g;
const FILLIN_RE = /\{\{FillIn\s*(?:"([^"]*)")?\s*(?:default="([^"]*)")?\s*\}\}/g;
const SET_RE = /\{\{Set\s+([A-Za-z_][\w-]*)\s*(?:=\s*([^}]*?)|"([^"]*)")\s*\}\}/g;
const REF_RE = /\{\{Ref\s+([A-Za-z_][\w-]*)\s*\}\}/g;
const SEQUENCE_RE = /\{\{MergeSequence\}\}/g;
const NEXT_RE = /\{\{(Next|NextRecord|NextIf)(?:\s+([^}=]+)=([^}]*))?\}\}/g;

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Every Ask/Fill-in prompt in the template, deduplicated. */
export function collectMergePrompts(template: string): MergePrompt[] {
  const prompts: MergePrompt[] = [];
  const seen = new Set<string>();
  for (const match of template.matchAll(ASK_RE)) {
    const bookmark = match[1] as string;
    if (seen.has(`ask:${bookmark}`)) continue;
    seen.add(`ask:${bookmark}`);
    prompts.push({
      kind: 'ask',
      bookmark,
      prompt: match[2] ?? bookmark,
      defaultValue: match[3] ?? '',
    });
  }
  for (const match of template.matchAll(FILLIN_RE)) {
    const prompt = match[1] ?? '';
    if (seen.has(`fill-in:${prompt}`)) continue;
    seen.add(`fill-in:${prompt}`);
    prompts.push({ kind: 'fill-in', bookmark: null, prompt, defaultValue: match[2] ?? '' });
  }
  return prompts;
}

interface StatefulToken {
  apply: () => string;
}

/**
 * Replace stateful tokens in one segment with placeholders, render
 * fields/If/SkipIf via `renderMerge`, then apply the tokens that
 * survived (a token inside a dropped If branch has no effect).
 * Returns null when Skip Record If drops the document.
 */
function renderSegment(
  segment: string,
  record: Record<string, string>,
  context: {
    mapping: Record<string, string | null>;
    recordNumber: number;
    sequence: number;
    bookmarks: Record<string, string>;
    fillInValue: (prompt: string, defaultValue: string) => string;
  },
): string | null {
  const tokens: StatefulToken[] = [];
  const placeholder = (apply: () => string) => {
    tokens.push({ apply });
    return `\uE000${tokens.length - 1}\uE001`;
  };
  let staged = segment.replace(/[\uE000\uE001]/g, '').replace(ASK_RE, () => placeholder(() => ''));
  staged = staged.replace(FILLIN_RE, (_m, prompt = '', defaultValue = '') =>
    placeholder(() => context.fillInValue(prompt, defaultValue)),
  );
  staged = staged.replace(SET_RE, (_whole, bookmark: string, equals?: string, quoted?: string) => {
    const raw = (quoted ?? equals ?? '').trim().replace(/^"|"$/g, '');
    return placeholder(() => {
      context.bookmarks[bookmark] = renderMerge(raw, record, { mapping: context.mapping }) ?? '';
      return '';
    });
  });
  staged = staged.replace(REF_RE, (_m, bookmark: string) =>
    placeholder(() => context.bookmarks[bookmark] ?? ''),
  );
  staged = staged.replace(SEQUENCE_RE, () => placeholder(() => String(context.sequence)));

  const rendered = renderMerge(staged, record, {
    mapping: context.mapping,
    recordNumber: context.recordNumber,
  });
  if (rendered === null) return null;
  return rendered.replace(
    /\uE000(\d+)\uE001/g,
    (_m, i: string) => tokens[Number(i)]?.apply() ?? '',
  );
}

interface MergeSegment {
  text: string;
  advance: boolean;
  condition?: [string, string];
}

/** Split at Next/NextIf; each segment renders against its record. */
function splitSegments(template: string): MergeSegment[] {
  const parts: MergeSegment[] = [];
  let last = 0;
  let pendingAdvance = false;
  let pendingCondition: [string, string] | undefined;
  for (const match of template.matchAll(NEXT_RE)) {
    parts.push({
      text: template.slice(last, match.index),
      advance: pendingAdvance,
      condition: pendingCondition,
    });
    pendingAdvance = true;
    pendingCondition =
      match[1] === 'NextIf' ? [(match[2] ?? '').trim(), (match[3] ?? '').trim()] : undefined;
    last = match.index + match[0].length;
  }
  parts.push({ text: template.slice(last), advance: pendingAdvance, condition: pendingCondition });
  return parts;
}

/** Ask prompts once, before the first document (Word behaviour), so
 * a Ref ahead of the Ask token still sees the answer. */
function seedAskBookmarks(
  prompts: MergePrompt[],
  answers: Record<string, string>,
  bookmarks: Record<string, string>,
  unanswered: string[],
): void {
  for (const prompt of prompts) {
    if (prompt.kind !== 'ask' || !prompt.bookmark) continue;
    const answer = answers[prompt.bookmark] ?? answers[prompt.prompt];
    if (answer === undefined && !prompt.defaultValue) unanswered.push(prompt.prompt);
    bookmarks[prompt.bookmark] = answer ?? prompt.defaultValue;
  }
}

/** Run a merge with the full §8 rule set; see module header. */
export function runMergeWithRules(
  template: string,
  table: RecipientTable,
  options: MergeWithRulesOptions = {},
): MergeWithRulesResult {
  const mapping = matchFields(table.fields);
  const prompts = collectMergePrompts(template);
  const answers = options.answers ?? {};
  const fillIns = options.fillIns ?? {};
  const bookmarks: Record<string, string> = {};
  const unanswered: string[] = [];

  seedAskBookmarks(prompts, answers, bookmarks, unanswered);

  const included = table.records.map((_, i) => i).filter((i) => table.included[i]);
  const documents: MergeWithRulesResult['documents'] = [];
  const skipped: number[] = [];
  let pointer = 0;
  let attempt = 0;

  while (pointer < included.length) {
    const startIndex = included[pointer] as number;
    const sequence = documents.length + 1;
    const fillInValue = (prompt: string, defaultValue: string): string => {
      const supplied = fillIns[prompt];
      const value = Array.isArray(supplied) ? supplied[attempt] : supplied;
      if (value === undefined && !defaultValue && !unanswered.includes(prompt))
        unanswered.push(prompt);
      return value ?? defaultValue;
    };

    const parts = splitSegments(template);

    let consumed = 1;
    let text = '';
    let dropped = false;
    for (const part of parts) {
      if (part.advance) {
        const current = table.records[included[pointer + consumed - 1] as number] ?? {};
        const holds =
          !part.condition || fold(current[part.condition[0]] ?? '') === fold(part.condition[1]);
        if (holds) consumed++;
      }
      const recordIndex = included[pointer + consumed - 1];
      const record = recordIndex === undefined ? {} : (table.records[recordIndex] ?? {});
      const rendered = renderSegment(part.text, record, {
        mapping,
        recordNumber: pointer + consumed,
        sequence,
        bookmarks,
        fillInValue,
      });
      if (rendered === null) {
        dropped = true;
        break;
      }
      text += rendered;
    }

    if (dropped) skipped.push(startIndex);
    else documents.push({ index: startIndex, text });
    pointer += consumed;
    attempt++;
  }

  return {
    documents,
    skipped,
    issues: validateRecipients(table),
    bookmarks,
    prompts,
    unanswered,
  };
}

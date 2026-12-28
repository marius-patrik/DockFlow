import { omitUndefined, type PartialUndefined } from '../lib/omit-undefined';
import {
  columnIndex,
  type SheetComment,
  type SheetNote,
  type SheetReviewSettings,
  type SheetWorkbook,
} from '../lib/sheet-model';
import { checkAccessibility } from '../lib/sheet-workbook-file';

/**
 * Review > Comments / Notes / Statistics / Accessibility (slice 22,
 * docs/plans/sheet-review.md). Pure workbook transforms; procedures in
 * sheet-review-procedures.ts auto-project as MCP tools.
 */
const now = () => new Date().toISOString();
const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function parseMentions(text: string): string[] {
  // A mention starts at a word boundary that is not part of an email
  // address (foo@bar.com is not a mention of bar.com), and trailing
  // sentence punctuation is not part of the name (@pmarius. -> pmarius).
  const pattern = /(?:^|[^\w.+-])@([\w]+(?:[.+_-][\w]+)*(?:@[\w-]+(?:\.[\w-]+)+)?)/g;
  return [...new Set([...text.matchAll(pattern)].map((m) => m[1]))];
}

function sheetOrThrow(workbook: SheetWorkbook, sheetId: string) {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) throw new Error(`Unknown sheet ${sheetId}`);
  return sheet;
}
function commentOrThrow(workbook: SheetWorkbook, id: string): SheetComment {
  const comment = workbook.comments.find((c) => c.id === id);
  if (!comment) throw new Error(`Unknown comment ${id}`);
  return comment;
}
const message = (author: string, text: string) => ({
  id: uid('msg'),
  author: author.trim(),
  text: text.trim(),
  createdAt: now(),
  mentions: parseMentions(text),
});

export function addComment(
  workbook: SheetWorkbook,
  input: { sheetId: string; ref: string; author: string; text: string },
): { workbook: SheetWorkbook; comment: SheetComment } {
  sheetOrThrow(workbook, input.sheetId);
  const comment: SheetComment = {
    id: uid('comment'),
    sheetId: input.sheetId,
    ref: input.ref.trim().toUpperCase(),
    resolved: false,
    createdAt: now(),
    messages: [message(input.author, input.text)],
  };
  workbook.comments.push(comment);
  return { workbook, comment };
}

export function replyComment(
  workbook: SheetWorkbook,
  input: { id: string; author: string; text: string },
) {
  const comment = commentOrThrow(workbook, input.id);
  comment.messages.push(message(input.author, input.text));
  comment.resolved = false;
  return { workbook, comment };
}

export function editCommentMessage(
  workbook: SheetWorkbook,
  input: { id: string; messageId: string; text: string },
) {
  const comment = commentOrThrow(workbook, input.id);
  const target = comment.messages.find((m) => m.id === input.messageId);
  if (!target) throw new Error(`Unknown message ${input.messageId}`);
  target.text = input.text.trim();
  target.mentions = parseMentions(input.text);
  return { workbook, comment };
}

export function deleteComment(workbook: SheetWorkbook, input: { id: string }) {
  commentOrThrow(workbook, input.id);
  workbook.comments = workbook.comments.filter((c) => c.id !== input.id);
  return { workbook };
}

export function setCommentResolved(
  workbook: SheetWorkbook,
  input: { id: string; resolved: boolean },
) {
  const comment = commentOrThrow(workbook, input.id);
  comment.resolved = input.resolved;
  return { workbook, comment };
}

export function addNote(
  workbook: SheetWorkbook,
  input: {
    sheetId: string;
    ref: string;
    author: string;
    text: string;
    visible?: boolean | undefined;
  },
): { workbook: SheetWorkbook; note: SheetNote } {
  sheetOrThrow(workbook, input.sheetId);
  const note: SheetNote = {
    id: uid('note'),
    sheetId: input.sheetId,
    ref: input.ref.trim().toUpperCase(),
    author: input.author.trim(),
    text: input.text.trim(),
    visible: input.visible ?? false,
    width: 192,
    height: 72,
  };
  workbook.notes.push(note);
  return { workbook, note };
}

export function editNote(
  workbook: SheetWorkbook,
  input: {
    id: string;
    text?: string | undefined;
    visible?: boolean | undefined;
    width?: number | undefined;
    height?: number | undefined;
  },
) {
  const note = workbook.notes.find((n) => n.id === input.id);
  if (!note) throw new Error(`Unknown note ${input.id}`);
  if (input.text !== undefined) note.text = input.text.trim();
  if (input.visible !== undefined) note.visible = input.visible;
  // Same bounds the procedure schema enforces, so direct/MCP callers of the
  // pure transform cannot persist a degenerate or non-finite note size.
  if (input.width !== undefined && Number.isFinite(input.width))
    note.width = Math.min(2000, Math.max(40, input.width));
  if (input.height !== undefined && Number.isFinite(input.height))
    note.height = Math.min(2000, Math.max(24, input.height));
  return { workbook, note };
}

export function deleteNote(workbook: SheetWorkbook, input: { id: string }) {
  if (!workbook.notes.some((n) => n.id === input.id)) throw new Error(`Unknown note ${input.id}`);
  workbook.notes = workbook.notes.filter((n) => n.id !== input.id);
  return { workbook };
}

/** Convert one note (or all when id omitted) to threaded comments. */
export function convertNotesToComments(
  workbook: SheetWorkbook,
  input: { id?: string | undefined },
) {
  const targets = input.id ? workbook.notes.filter((n) => n.id === input.id) : [...workbook.notes];
  if (input.id && targets.length === 0) throw new Error(`Unknown note ${input.id}`);
  // Validate every target before mutating: a note on a deleted sheet must
  // not leave earlier notes converted-but-not-removed, or a retry would
  // duplicate their comments.
  for (const note of targets) sheetOrThrow(workbook, note.sheetId);
  for (const note of targets)
    addComment(workbook, {
      sheetId: note.sheetId,
      ref: note.ref,
      author: note.author,
      text: note.text,
    });
  const converted = new Set(targets.map((n) => n.id));
  workbook.notes = workbook.notes.filter((n) => !converted.has(n.id));
  return { workbook, converted: targets.length };
}

const refOrder = (ref: string) => {
  const match = /^([A-Z]+)(\d+)$/.exec(ref.toUpperCase());
  return match ? Number(match[2]) * 16384 + columnIndex(match[1]) : 0;
};

/** Comments in reading order: sheet order, then row-major ref. */
export function sortedComments(workbook: SheetWorkbook): SheetComment[] {
  const order = new Map(workbook.sheetOrder.map((id, i) => [id, i]));
  // Comments on a sheet no longer in sheetOrder sort after known sheets,
  // not interleaved with the first sheet; same-cell threads keep insertion
  // order so previous/next navigation is deterministic.
  return workbook.comments
    .map((comment, index) => ({ comment, index }))
    .sort(
      (a, b) =>
        (order.get(a.comment.sheetId) ?? workbook.sheetOrder.length) -
          (order.get(b.comment.sheetId) ?? workbook.sheetOrder.length) ||
        refOrder(a.comment.ref) - refOrder(b.comment.ref) ||
        a.index - b.index,
    )
    .map(({ comment }) => comment);
}

/** Previous/next comment navigation, wrapping (Excel Review > Previous/Next). */
export function commentNavigation(
  workbook: SheetWorkbook,
  input: { currentId?: string | undefined; direction: 'previous' | 'next' },
) {
  const sorted = sortedComments(workbook);
  if (sorted.length === 0) return { comment: null, index: -1, total: 0 };
  const current = sorted.findIndex((c) => c.id === input.currentId);
  const step = input.direction === 'next' ? 1 : -1;
  const index =
    current === -1
      ? step === 1
        ? 0
        : sorted.length - 1
      : (current + step + sorted.length) % sorted.length;
  return { comment: sorted[index], index, total: sorted.length };
}

export function workbookStatistics(workbook: SheetWorkbook) {
  const stats = {
    sheets: workbook.sheetOrder.length,
    hiddenSheets: 0,
    cellsWithData: 0,
    formulas: 0,
    numbers: 0,
    textCells: 0,
    booleans: 0,
    errors: 0,
    words: 0,
    mergedRanges: 0,
    tables: 0,
    charts: 0,
    hyperlinks: 0,
    dataValidations: 0,
    conditionalFormats: 0,
    definedNames: workbook.definedNames.length,
    comments: workbook.comments.length,
    unresolvedComments: workbook.comments.filter((c) => !c.resolved).length,
    notes: workbook.notes.length,
  };
  for (const sheet of Object.values(workbook.sheets)) {
    if (sheet.hidden) stats.hiddenSheets++;
    stats.mergedRanges += sheet.mergeData.length;
    stats.tables += sheet.tables.length;
    stats.charts += sheet.charts.length;
    stats.hyperlinks += sheet.hyperlinks.length;
    stats.dataValidations += sheet.dataValidations.length;
    stats.conditionalFormats += sheet.conditionalFormats.length;
    for (const cols of Object.values(sheet.cellData))
      for (const cell of Object.values(cols)) {
        // A cleared cell can linger as an empty string; it is not data
        // (a formula returning "" still counts via cell.f).
        if ((cell.v === undefined || cell.v === '') && !cell.f) continue;
        stats.cellsWithData++;
        if (cell.f) stats.formulas++;
        if (typeof cell.v === 'number') stats.numbers++;
        if (typeof cell.v === 'boolean') stats.booleans++;
        if (typeof cell.v === 'string') {
          stats.textCells++;
          if (/^#(DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|GETTING_DATA)$/.test(cell.v))
            stats.errors++;
          stats.words += cell.v.split(/\s+/).filter(Boolean).length;
        }
      }
  }
  return stats;
}

/** Accessibility pane data: checker findings + chart alt text + reading order. */
export function reviewAccessibility(workbook: SheetWorkbook) {
  const findings = checkAccessibility(workbook).map((f) => ({ ...f }));
  for (const sheet of Object.values(workbook.sheets))
    for (const chart of sheet.charts)
      if (!chart.altText?.trim())
        findings.push({
          kind: 'chart-missing-alt-text',
          severity: 'warning' as const,
          message: `Chart “${chart.title || chart.id}” on ${sheet.name} has no alt text`,
          location: sheet.name,
        });
  // Exact duplicates (same kind/severity/message/location) carry no extra
  // information and would collide as list keys in the pane.
  const seen = new Set<string>();
  return {
    findings: findings.filter((f) => {
      const key = `${f.kind}|${f.severity}|${f.location ?? ''}|${f.message}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }),
    readingOrder: workbook.sheetOrder.map((id) => workbook.sheets[id]?.name ?? id),
  };
}

export function setChartAltText(
  workbook: SheetWorkbook,
  input: { sheetId: string; chartId: string; altText: string },
) {
  const sheet = sheetOrThrow(workbook, input.sheetId);
  const chart = sheet.charts.find((c) => c.id === input.chartId);
  if (!chart) throw new Error(`Unknown chart ${input.chartId}`);
  chart.altText = input.altText.trim() || undefined;
  return { workbook };
}

export function setReviewSettings(
  workbook: SheetWorkbook,
  input: PartialUndefined<SheetReviewSettings>,
) {
  workbook.review = { ...workbook.review, ...omitUndefined(input) };
  return { workbook, review: workbook.review };
}

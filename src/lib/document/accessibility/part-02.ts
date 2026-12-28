/** Part 2 of 2 — split from ../accessibility.ts; entry re-exports all parts. */
import type {
  A11yMetadata,
  A11ySeverity,
  AltTextKind,
  AltTextTarget,
  DocNode,
  ReadingOrderEntry,
} from './part-01';
import {
  A11Y_LANGUAGES,
  A11Y_RULES,
  ALT_NODE_KINDS,
  asNode,
  collectAltTextTargets,
  contrastRatio,
  headingLevel,
  isValidLanguageTag,
  kindLabel,
  nodeAtPath,
  nodeText,
  normalizeA11yMetadata,
  normalizeA11ySettings,
  RULE_BY_ID,
  topBlocks,
  walkDoc,
} from './part-01';

/** The sequence a screen reader announces: document order, decorative skipped. */
export function readingOrder(doc: unknown): ReadingOrderEntry[] {
  const targets = collectAltTextTargets(doc);
  const byBlock = new Map<number, AltTextTarget[]>();
  for (const target of targets) {
    const list = byBlock.get(target.blockIndex) ?? [];
    list.push(target);
    byBlock.set(target.blockIndex, list);
  }
  const entries: ReadingOrderEntry[] = [];
  topBlocks(doc).forEach((block, blockIndex) => {
    const level = headingLevel(block);
    const text = nodeText(block).trim();
    if (block.type === 'table') {
      const rows = (block.content ?? []).filter((row) => row.type === 'tableRow');
      const cols = rows[0]?.content?.length ?? 0;
      const header = rows[0] ? nodeText(rows[0]).trim() : '';
      entries.push({
        blockIndex,
        kind: 'table',
        label: `Table, ${rows.length} rows, ${cols} columns${header ? `: ${header.slice(0, 80)}` : ''}`,
        floating: false,
      });
    } else if (level) {
      entries.push({
        blockIndex,
        kind: 'heading',
        label: `Heading ${level}: ${text || '(empty)'}`,
        floating: false,
      });
    } else if (block.type === 'bulletList' || block.type === 'orderedList') {
      entries.push({
        blockIndex,
        kind: 'list',
        label: `List, ${(block.content ?? []).length} items`,
        floating: false,
      });
    } else if (text) {
      entries.push({ blockIndex, kind: 'text', label: text.slice(0, 160), floating: false });
    }
    for (const target of byBlock.get(blockIndex) ?? []) {
      if (target.kind === 'table' || target.alt.decorative) continue;
      entries.push({
        blockIndex,
        kind: 'object',
        label: `${kindLabel(target.kind)}: ${target.alt.description || target.alt.title || '(no alt text)'}`,
        floating: target.floating,
      });
    }
  });
  return entries;
}

/** Designate the first row of a table as its repeating header row. */
export function designateTableHeader(doc: unknown, tablePath: number[]): unknown {
  const clone = JSON.parse(JSON.stringify(asNode(doc))) as DocNode;
  const root: DocNode = clone.type === 'doc' ? clone : { type: 'doc', content: [clone] };
  const table = nodeAtPath(root, tablePath);
  if (table?.type !== 'table') return doc;
  table.attrs = { ...(table.attrs ?? {}), repeatHeaderRow: true };
  const firstRow = (table.content ?? []).find((row) => row.type === 'tableRow');
  if (firstRow) {
    firstRow.content = (firstRow.content ?? []).map((cell) =>
      cell.type === 'tableCell' ? { ...cell, type: 'tableHeader' } : cell,
    );
  }
  return root;
}

export interface StructureNode {
  tag: string;
  text?: string;
  alt?: string;
  lang?: string;
  children?: StructureNode[];
}

/** Tagged-PDF-ready structure manifest (Document/H/P/Figure/Table/…). */
export function structureTree(doc: unknown, metadataInput?: unknown): StructureNode {
  const metadata = normalizeA11yMetadata(metadataInput);
  const targets = new Map(
    collectAltTextTargets(doc).map((target) => [target.path.join('.'), target]),
  );
  const convert = (node: DocNode, path: number[]): StructureNode | null => {
    const level = headingLevel(node);
    if (level) return { tag: `H${level}`, text: nodeText(node).trim() };
    const kind = node.type ? ALT_NODE_KINDS[node.type] : undefined;
    if (kind && kind !== 'table') {
      const target = targets.get(path.join('.'));
      if (target?.alt.decorative) return { tag: 'Artifact' };
      return {
        tag: 'Figure',
        alt: target?.alt.description || target?.alt.title || '',
      };
    }
    if (node.type === 'table') {
      return {
        tag: 'Table',
        children: (node.content ?? [])
          .filter((row) => row.type === 'tableRow')
          .map((row) => ({
            tag: 'TR',
            children: (row.content ?? []).map((cell) => ({
              tag: cell.type === 'tableHeader' ? 'TH' : 'TD',
              text: nodeText(cell).trim(),
            })),
          })),
      };
    }
    if (node.type === 'bulletList' || node.type === 'orderedList') {
      return {
        tag: 'L',
        children: (node.content ?? []).map((item) => ({
          tag: 'LI',
          text: nodeText(item).trim(),
        })),
      };
    }
    const text = nodeText(node).trim();
    return text ? { tag: 'P', text } : null;
  };
  const children = topBlocks(doc)
    .map((block, index) => convert(block, [index]))
    .filter((node): node is StructureNode => node !== null);
  return {
    tag: 'Document',
    text: metadata.title,
    lang: metadata.language,
    children,
  };
}

// --- captions ---------------------------------------------------------------------

export interface CaptionCue {
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export function parseTimestamp(raw: string): number | null {
  const match = /^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(raw.trim());
  if (!match) return null;
  return (
    Number(match[1] ?? 0) * 3600 +
    Number(match[2]) * 60 +
    Number(match[3]) +
    Number(match[4]) / 1000
  );
}

/** Parse a WebVTT caption track into cues (junk-tolerant). */
export function parseWebVtt(input: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  const blocks = String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split('\n').filter((line) => line.trim());
    const timingAt = lines.findIndex((line) => line.includes('-->'));
    if (timingAt < 0) continue;
    const [startRaw, endRaw] = (lines[timingAt] ?? '').split('-->');
    const start = parseTimestamp(startRaw ?? '');
    const end = parseTimestamp((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (start === null || end === null) continue;
    cues.push({
      startSeconds: start,
      endSeconds: end,
      text: lines
        .slice(timingAt + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim(),
    });
  }
  return cues;
}

export function validateCaptions(input: string, durationSeconds?: number) {
  const cues = parseWebVtt(input);
  const problems: string[] = [];
  if (!cues.length) problems.push('No caption cues found.');
  cues.forEach((cue, index) => {
    if (cue.endSeconds <= cue.startSeconds)
      problems.push(`Cue ${index + 1} ends before it starts.`);
    if (!cue.text) problems.push(`Cue ${index + 1} has no text.`);
    const previous = cues[index - 1];
    if (previous && cue.startSeconds < previous.startSeconds) {
      problems.push(`Cue ${index + 1} is out of order.`);
    }
  });
  const covered = cues.reduce(
    (total, cue) => total + Math.max(0, cue.endSeconds - cue.startSeconds),
    0,
  );
  const coveragePercent =
    durationSeconds && durationSeconds > 0
      ? Math.min(100, Math.round((covered / durationSeconds) * 100))
      : null;
  return { cues, problems, coveragePercent, valid: problems.length === 0 };
}

// --- announcements + gate -----------------------------------------------------------

export type AnnouncementEvent =
  | { kind: 'selection'; text: string }
  | { kind: 'formatting'; description: string }
  | { kind: 'comment'; author: string; text: string }
  | { kind: 'revision'; description: string }
  | { kind: 'field-result'; instruction: string; result: string }
  | { kind: 'check-complete'; errors: number; warnings: number; tips: number };

/** Screen-reader announcement text for editor events (aria-live). */
export function announcementFor(event: AnnouncementEvent): string {
  switch (event.kind) {
    case 'selection':
      return event.text.trim()
        ? `Selected: ${event.text.trim().slice(0, 120)}`
        : 'Selection cleared';
    case 'formatting':
      return `Formatting: ${event.description}`;
    case 'comment':
      return `Comment by ${event.author || 'unknown'}: ${event.text.slice(0, 160)}`;
    case 'revision':
      return `Revision: ${event.description}`;
    case 'field-result':
      return `Field ${event.instruction} updated: ${event.result.slice(0, 120)}`;
    case 'check-complete':
      return `Accessibility check complete: ${event.errors} errors, ${event.warnings} warnings, ${event.tips} tips.`;
  }
}

export interface A11yIssue {
  id: string;
  rule: string;
  severity: A11ySeverity;
  title: string;
  guidance: string;
  targetLabel: string;
  blockIndex: number;
  path: number[] | null;
}

export interface A11yReport {
  issues: A11yIssue[];
  summary: { errors: number; warnings: number; tips: number; score: number };
  metadata: A11yMetadata;
}

export function accessibilityGate(
  report: A11yReport,
  settingsInput: unknown,
  action: 'save' | 'export',
): { remind: boolean; message: string } {
  const settings = normalizeA11ySettings(settingsInput);
  const enabled = action === 'save' ? settings.checkOnSave : settings.checkOnExport;
  const { errors, warnings } = report.summary;
  if (!enabled || (errors === 0 && warnings === 0)) return { remind: false, message: '' };
  return {
    remind: true,
    message: `Accessibility: ${errors} errors and ${warnings} warnings before ${action === 'save' ? 'saving' : 'exporting'}.`,
  };
}

// --- checker -------------------------------------------------------------------------

export const VAGUE_LINK_TEXT = new Set([
  'click here',
  'here',
  'link',
  'this',
  'more',
  'read more',
  'go',
  'info',
]);

export function checkAccessibility(doc: unknown, metadataInput?: unknown): A11yReport {
  const metadata = normalizeA11yMetadata(metadataInput);
  const issues: A11yIssue[] = [];
  let counter = 0;
  const add = (
    ruleId: string,
    targetLabel: string,
    blockIndex: number,
    path: number[] | null,
    detail?: string,
  ) => {
    const rule = RULE_BY_ID.get(ruleId);
    if (!rule) return;
    issues.push({
      id: `a11y-${++counter}`,
      rule: ruleId,
      severity: rule.severity,
      title: detail ? `${rule.title} — ${detail}` : rule.title,
      guidance: rule.guidance,
      targetLabel,
      blockIndex,
      path,
    });
  };

  if (!metadata.title) add('missing-title', 'Document', -1, null);
  if (!isValidLanguageTag(metadata.language)) add('missing-language', 'Document', -1, null);

  // Alt text + floating + captions.
  for (const target of collectAltTextTargets(doc)) {
    const { description, decorative } = target.alt;
    if (!decorative && !description && target.kind !== 'table') {
      add('missing-alt-text', target.label, target.blockIndex, target.path);
    }
    if (
      description &&
      (/\.(png|jpe?g|gif|svg|webp|bmp|tiff?)$/i.test(description) ||
        /^(img|dsc|pxl)[\s_-]?\d+/i.test(description))
    ) {
      add('alt-text-filename', target.label, target.blockIndex, target.path);
    }
    if (description.length > 250) {
      add(
        'alt-text-long',
        target.label,
        target.blockIndex,
        target.path,
        `${description.length} characters`,
      );
    }
    if (/^(image|picture|photo|graphic|chart) of\b/i.test(description)) {
      add('alt-text-redundant', target.label, target.blockIndex, target.path);
    }
    if (target.floating) {
      add('floating-object', target.label, target.blockIndex, target.path);
      add('reading-order', target.label, target.blockIndex, target.path);
    }
    if (target.kind === 'video' || target.kind === 'audio') {
      const node = nodeAtPath(doc, target.path);
      const captions = node?.attrs?.captions ?? node?.attrs?.captionTrack;
      if (typeof captions !== 'string' || !captions.trim()) {
        add('missing-captions', target.label, target.blockIndex, target.path);
      }
    }
  }

  // Headings.
  const blocks = topBlocks(doc);
  let previousLevel = 0;
  let headingCount = 0;
  blocks.forEach((block, blockIndex) => {
    const level = headingLevel(block);
    if (!level) return;
    headingCount += 1;
    if (!nodeText(block).trim()) add('empty-heading', `Heading ${level}`, blockIndex, [blockIndex]);
    if (previousLevel && level > previousLevel + 1) {
      add(
        'heading-order',
        `Heading ${level}: ${nodeText(block).trim().slice(0, 40)}`,
        blockIndex,
        [blockIndex],
        `follows Heading ${previousLevel}`,
      );
    }
    previousLevel = level;
  });
  if (!headingCount && blocks.filter((block) => nodeText(block).trim()).length >= 3) {
    add('no-headings', 'Document', -1, null);
  }

  // Tables, links, contrast, repeated blanks.
  let emptyRun = 0;
  blocks.forEach((block, blockIndex) => {
    const text = nodeText(block);
    if (block.type === 'paragraph' && !text.trim()) {
      emptyRun += 1;
      if (emptyRun === 3) add('repeated-blanks', 'Empty paragraphs', blockIndex, [blockIndex]);
    } else {
      emptyRun = 0;
    }
    if (/ {3,}|\t{2,}/.test(text)) {
      add('repeated-blanks', text.trim().slice(0, 40) || 'Paragraph', blockIndex, [blockIndex]);
    }
  });

  for (const { node, path, blockIndex } of walkDoc(doc)) {
    if (node.type === 'table') {
      const rows = (node.content ?? []).filter((row) => row.type === 'tableRow');
      const firstRow = rows[0];
      const hasHeader = (firstRow?.content ?? []).some((cell) => cell.type === 'tableHeader');
      if (rows.length > 1 && !hasHeader) {
        add('missing-table-header', 'Table', blockIndex, path);
      }
      let merged = false;
      rows.forEach((row, rowIndex) => {
        const cells = row.content ?? [];
        if (cells.length && cells.every((cell) => !nodeText(cell).trim())) {
          add('blank-table-row-column', 'Table', blockIndex, path, `row ${rowIndex + 1} is blank`);
        }
        for (const cell of cells) {
          if (Number(cell.attrs?.colspan) > 1 || Number(cell.attrs?.rowspan) > 1) merged = true;
        }
      });
      const columnCount = Math.max(0, ...rows.map((row) => (row.content ?? []).length));
      for (let column = 0; column < columnCount; column += 1) {
        const blank = rows.every((row) => {
          const cell = (row.content ?? [])[column];
          return !cell || !nodeText(cell).trim();
        });
        if (blank && rows.length > 1) {
          add('blank-table-row-column', 'Table', blockIndex, path, `column ${column + 1} is blank`);
        }
      }
      if (merged) add('merged-cells', 'Table', blockIndex, path);
    }
    if (typeof node.text === 'string') {
      for (const mark of node.marks ?? []) {
        if (mark.type === 'link') {
          const label = node.text.trim().toLowerCase();
          const href = String(mark.attrs?.href ?? '');
          if (!label || VAGUE_LINK_TEXT.has(label) || label === href.toLowerCase()) {
            add('link-text', node.text.trim() || href || 'Link', blockIndex, path);
          }
        }
      }
      const colour = (node.marks ?? []).find((mark) => mark.type === 'textStyle')?.attrs?.color;
      const highlight = (node.marks ?? []).find((mark) => mark.type === 'highlight')?.attrs?.color;
      if (typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour)) {
        const background =
          typeof highlight === 'string' && /^#[0-9a-f]{6}$/i.test(highlight)
            ? highlight
            : '#ffffff';
        const ratio = contrastRatio(colour, background);
        if (ratio < 4.5) {
          add(
            'colour-contrast',
            node.text.trim().slice(0, 40) || 'Text',
            blockIndex,
            path,
            `${ratio}:1`,
          );
        }
      }
    }
  }

  const summary = {
    errors: issues.filter((issue) => issue.severity === 'error').length,
    warnings: issues.filter((issue) => issue.severity === 'warning').length,
    tips: issues.filter((issue) => issue.severity === 'tip').length,
    score: 0,
  };
  summary.score = Math.max(0, 100 - summary.errors * 10 - summary.warnings * 4 - summary.tips);
  const severityRank: Record<A11ySeverity, number> = { error: 0, warning: 1, tip: 2 };
  issues.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || a.blockIndex - b.blockIndex,
  );
  return { issues, summary, metadata };
}

export function accessibilityCatalogue() {
  return {
    rules: A11Y_RULES,
    languages: A11Y_LANGUAGES,
    altTextKinds: [
      'picture',
      'shape',
      'textbox',
      'chart',
      'smartart',
      'drawing',
      'table',
      'equation',
      'video',
      'audio',
      'model3d',
    ] as AltTextKind[],
    defaults: {
      metadata: normalizeA11yMetadata(null),
      settings: normalizeA11ySettings(null),
    },
  };
}

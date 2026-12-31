import { type A11yIssue, type A11yReport, VAGUE_LINK_TEXT } from './a11y-report-types';
import { type A11ySeverity, RULE_BY_ID } from './accessibility-model';
import { collectAltTextTargets } from './collect-alt-text-targets';
import { contrastRatio } from './contrast-ratio';
import { headingLevel } from './heading-level';
import { isValidLanguageTag } from './is-valid-language-tag';
import { nodeAtPath } from './node-at-path';
import { nodeText } from './node-text';
import { normalizeA11yMetadata } from './normalize-a11y-metadata';
import { topBlocks } from './top-blocks';
import { walkDoc } from './walk-doc';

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

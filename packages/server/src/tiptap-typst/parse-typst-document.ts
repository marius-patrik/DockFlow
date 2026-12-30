import type { TiptapNode } from '@dockflow/lib/document-types';
import { coverTemplate } from '@dockflow/plugin-document/functions/cover-template';
import { normalizeTextObject } from '@dockflow/plugin-document/functions/insert-text';
import { isDefaultArrange } from '@dockflow/plugin-document/functions/is-default-arrange';
import { listFormatFromTypstSet } from '@dockflow/plugin-document/functions/list-format-from-typst-set';
import { normalizeChart } from '@dockflow/plugin-document/functions/normalize-chart';
import { normalizeDocumentDrawing } from '@dockflow/plugin-document/functions/normalize-document-drawing';
import { normalizeDocumentShape } from '@dockflow/plugin-document/functions/normalize-document-shape';
import { normalizeObjectArrange } from '@dockflow/plugin-document/functions/normalize-object-arrange';
import { normalizeSmartArt } from '@dockflow/plugin-document/functions/smartart';
import { listNodeFromLines } from './list-node-from-lines';
import { paragraphNode } from './paragraph-node';
import { parseTypstInlines } from './parse-typst-inlines';
import { unwrapParagraphFormat } from './unwrap-paragraph-format';

export function parseTypstDocument(source: string): { doc: TiptapNode; unsupported: string[] } {
  const unsupported = new Set<string>();
  const blocks: TiptapNode[] = [];
  const lines = source.split('\n');
  let i = 0;
  // Serializer emits `#pagebreak()` before a pageBreakBefore block.
  let pendingPageBreak = false;
  // Cover markers precede their block; record the target block index
  // and merge the attrs in after the parse (blocks are pushed from
  // many branches below).
  const coverMarkers: Array<{ index: number; attrs: Record<string, unknown> }> = [];
  // Arrange markers precede their object block; same merge pattern.
  const arrangeMarkers: Array<{ index: number; arrange: unknown }> = [];
  const isBlank = (line: string) => line.trim() === '';
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (isBlank(line)) {
      i += 1;
      continue;
    }
    // Styled list wrapper emitted by the serializer:
    // #block[ / #set list|enum(…) / - items / ]
    if (line.trim() === '#block[' && i + 1 < lines.length) {
      const format = listFormatFromTypstSet(lines[i + 1]!.trim());
      if (format) {
        const listLines: string[] = [];
        let j = i + 2;
        while (j < lines.length && lines[j]!.trim() !== ']') {
          listLines.push(lines[j] ?? '');
          j += 1;
        }
        const attrs: Record<string, unknown> = {};
        if (format.bulletStyle) attrs.listStyle = format.bulletStyle;
        if (format.bulletSymbol) attrs.bulletSymbol = format.bulletSymbol;
        if (format.numberFormat) attrs.listStyle = format.numberFormat;
        if (format.multilevel) attrs.multilevel = true;
        if (format.start !== null && format.start !== undefined) attrs.start = format.start;
        const node = listNodeFromLines(listLines, attrs);
        if (node) blocks.push(node);
        i = j + 1;
        continue;
      }
    }
    const arrangeMarker = /^\/\/ dockflow-arrange: (\{.*\})$/.exec(line.trim());
    if (arrangeMarker) {
      try {
        const arrange = normalizeObjectArrange(JSON.parse(arrangeMarker[1] ?? ''));
        if (!isDefaultArrange(arrange)) {
          arrangeMarkers.push({ index: blocks.length, arrange });
        }
      } catch {
        unsupported.add('dockflow-arrange');
      }
      i += 1;
      continue;
    }
    const cover = /^\/\/ dockflow-cover: ([a-z-]+)\/([a-z]+)$/.exec(line.trim());
    if (cover) {
      coverMarkers.push({
        index: blocks.length,
        attrs: { coverTemplate: coverTemplate(cover[1]).id, coverField: cover[2] },
      });
      i += 1;
      continue;
    }
    // Shape/icon marker emitted by the serializer; the following
    // #box fallback line is its PDF rendering, not a paragraph.
    const shapeMarker = /^\/\/ dockflow-shape: (\{.*\})$/.exec(line.trim());
    if (shapeMarker) {
      try {
        blocks.push({
          type: 'documentShape',
          attrs: { shape: normalizeDocumentShape(JSON.parse(shapeMarker[1] ?? '')) },
        });
      } catch {
        unsupported.add('dockflow-shape');
      }
      i += 1;
      if (i < lines.length && /^#(box|float|align|place|rotate|scale)\(/.test(lines[i]!.trim()))
        i += 1;
      continue;
    }
    // Drawing marker emitted by the serializer; the following #box
    // fallback (multi-line ink curves) is its PDF rendering.
    const drawingMarker = /^\/\/ dockflow-drawing: (\{.*\})$/.exec(line.trim());
    if (drawingMarker) {
      try {
        blocks.push({
          type: 'documentDrawing',
          attrs: { drawing: normalizeDocumentDrawing(JSON.parse(drawingMarker[1] ?? '')) },
        });
      } catch {
        unsupported.add('dockflow-drawing');
      }
      i += 1;
      if (i < lines.length && /^#(box|float|align|place|rotate|scale)\(/.test(lines[i]!.trim())) {
        while (i < lines.length && !/^\]+$/.test(lines[i]!.trim())) i += 1;
        i += 1;
      }
      continue;
    }
    // SmartArt marker emitted by the serializer; the following #box
    // fallback line is its PDF rendering, not a paragraph.
    const smartArtMarker = /^\/\/ dockflow-smartart: (\{.*\})$/.exec(line.trim());
    if (smartArtMarker) {
      try {
        blocks.push({
          type: 'documentSmartArt',
          attrs: { smartart: normalizeSmartArt(JSON.parse(smartArtMarker[1] ?? '')) },
        });
      } catch {
        unsupported.add('dockflow-smartart');
      }
      i += 1;
      if (i < lines.length && /^#(box|float|align|place|rotate|scale)\(/.test(lines[i]!.trim()))
        i += 1;
      continue;
    }
    // Chart marker emitted by the serializer; the following #box
    // fallback line is its PDF rendering, not a paragraph.
    const chartMarker = /^\/\/ dockflow-chart: (\{.*\})$/.exec(line.trim());
    if (chartMarker) {
      try {
        blocks.push({
          type: 'documentChart',
          attrs: { chart: normalizeChart(JSON.parse(chartMarker[1] ?? '')) },
        });
      } catch {
        unsupported.add('dockflow-chart');
      }
      i += 1;
      if (i < lines.length && /^#(box|float|align|place|rotate|scale)\(/.test(lines[i]!.trim()))
        i += 1;
      continue;
    }
    // Text-object marker emitted by the serializer; the following
    // #box fallback line is its PDF rendering, not a paragraph.
    const textObjectMarker = /^\/\/ dockflow-text-object: (\{.*\})$/.exec(line.trim());
    if (textObjectMarker) {
      try {
        blocks.push({
          type: 'documentTextBox',
          attrs: { object: normalizeTextObject(JSON.parse(textObjectMarker[1] ?? '')) },
        });
      } catch {
        unsupported.add('dockflow-text-object');
      }
      i += 1;
      if (i < lines.length && /^#box\(/.test(lines[i]!.trim())) i += 1;
      continue;
    }
    // Style definitions emitted by the serializer: the catalogue in
    // plugins/document/functions/styles.ts is the source of truth on re-import.
    if (/^\/\/ dockflow-styles:/.test(line.trim())) {
      i += 1;
      continue;
    }
    if (/^\s*#let dockflow-style-[a-z0-9-]+\(body\)/.test(line)) {
      i += 1;
      continue;
    }
    // Preamble / set rules: page setup lives in settings, not content.
    if (/^\s*#(set|show|import|let)\b/.test(line)) {
      unsupported.add('typst-rule');
      i += 1;
      continue;
    }
    if (line.trim() === '#colbreak()') {
      blocks.push({ type: 'paragraph', attrs: { columnBreakBefore: true }, content: [] });
      i += 1;
      continue;
    }
    if (line.trim() === '#pagebreak()') {
      if (pendingPageBreak) {
        // Two breaks in a row: the first tops a blank page (empty
        // page-break-before paragraph), the second still applies to
        // the next block.
        blocks.push({ type: 'paragraph', attrs: { pageBreakBefore: true }, content: [] });
      }
      pendingPageBreak = true;
      i += 1;
      continue;
    }
    const verticalSpace = /^#v\(([0-9.]+)pt\)$/.exec(line.trim());
    if (verticalSpace) {
      const attrs: Record<string, unknown> = {};
      if (Number(verticalSpace[1]) > 0) attrs.spaceBeforePt = Number(verticalSpace[1]);
      if (pendingPageBreak) attrs.pageBreakBefore = true;
      pendingPageBreak = false;
      blocks.push({ type: 'paragraph', attrs, content: [] });
      i += 1;
      continue;
    }
    const heading = /^(={1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: 'heading',
        attrs: {
          level: heading[1]!.length,
          ...(pendingPageBreak ? { pageBreakBefore: true } : {}),
        },
        content: parseTypstInlines(
          heading[2]!.trim().replace(/\s*<[\p{L}_][\p{L}\p{N}_-]*>$/u, ''),
        ),
      });
      pendingPageBreak = false;
      i += 1;
      continue;
    }
    if (/^```/.test(line)) {
      const language = line.slice(3).trim();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i] ?? '')) {
        code.push(lines[i] ?? '');
        i += 1;
      }
      i += 1; // closing fence
      blocks.push({
        type: 'codeBlock',
        attrs: { language: language || null },
        content: code.length ? [{ type: 'text', text: code.join('\n') }] : [],
      });
      continue;
    }
    if (/^#line\(/.test(line.trim())) {
      const ruleMarker = coverMarkers.find(
        (entry) => entry.index === blocks.length && entry.attrs.coverField === 'rule',
      );
      if (ruleMarker) {
        const stroke = /stroke:\s*([0-9.]+)pt \+ rgb\("(#[0-9a-fA-F]{6})"\)/.exec(line);
        blocks.push({
          type: 'paragraph',
          attrs: {
            textAlign: coverTemplate(ruleMarker.attrs.coverTemplate).align,
            spaceBeforePt: 12,
            spaceAfterPt: 12,
            borderPreset: 'bottom',
            borderColor: stroke?.[2]?.toLowerCase() ?? '#000000',
            borderWidthPt: stroke ? Number(stroke[1]) : 2.25,
            borderStyle: 'solid',
          },
          content: [],
        });
      } else {
        blocks.push({ type: 'horizontalRule' });
      }
      i += 1;
      continue;
    }
    const quote = /^#quote\(block:\s*true\)\[(.*)\]\s*$/.exec(line.trim());
    if (quote) {
      blocks.push({ type: 'blockquote', content: [paragraphNode(quote[1] ?? '')] });
      i += 1;
      continue;
    }
    const unwrapped = unwrapParagraphFormat(line.trim());
    if (unwrapped) {
      const innerHeading = /^(={1,6})\s+(.*)$/.exec(unwrapped.text);
      const node: TiptapNode = innerHeading
        ? {
            type: 'heading',
            attrs: { level: innerHeading[1]!.length },
            content: parseTypstInlines(
              innerHeading[2]!.trim().replace(/\s*<[\p{L}_][\p{L}\p{N}_-]*>$/u, ''),
            ),
          }
        : paragraphNode(unwrapped.text);
      node.attrs = {
        ...node.attrs,
        ...unwrapped.attrs,
        ...(pendingPageBreak ? { pageBreakBefore: true } : {}),
      };
      pendingPageBreak = false;
      blocks.push(node);
      i += 1;
      continue;
    }
    const table = /^#table\(columns:\s*(\d+),\s*(.*)\)\s*$/.exec(line.trim());
    if (table) {
      const columns = Number(table[1]);
      const cells = [...table[2]!.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]);
      const rows: TiptapNode[] = [];
      for (let r = 0; r < cells.length; r += columns) {
        const rowCells = cells.slice(r, r + columns).map((cell, index) => {
          const header = /^\*(.*)\*$/.exec(cell!.trim());
          return {
            type: r === 0 && header ? 'tableHeader' : 'tableCell',
            content: [paragraphNode(header?.[1] ?? cell ?? '')],
            ...(index === -1 ? {} : {}),
          } as TiptapNode;
        });
        rows.push({ type: 'tableRow', content: rowCells });
      }
      blocks.push({ type: 'table', content: rows });
      i += 1;
      continue;
    }
    // Lists, nested by two-space indent levels.
    if (/^\s*[-+]\s+/.test(line)) {
      const listLines: string[] = [];
      while (i < lines.length && /^\s*[-+]\s+/.test(lines[i] ?? '')) {
        listLines.push(lines[i] ?? '');
        i += 1;
      }
      const node = listNodeFromLines(listLines);
      if (node) blocks.push(node);
      continue;
    }
    // Plain paragraph: gather until blank line / block starter.
    const para: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      !isBlank(lines[i] ?? '') &&
      !/^(={1,6}\s|```|\s*[-+]\s|#)/.test(lines[i] ?? '')
    ) {
      para.push(lines[i]!.trim());
      i += 1;
    }
    const text = para.join(' ');
    if (/^#image\(/.test(text)) {
      const inlines = parseTypstInlines(text);
      blocks.push(...inlines.filter((node) => node.type === 'image'));
    } else {
      if (text.includes('#')) unsupported.add('typst-inline-function');
      const node = paragraphNode(text);
      if (pendingPageBreak) node.attrs = { ...node.attrs, pageBreakBefore: true };
      pendingPageBreak = false;
      blocks.push(node);
    }
  }
  if (blocks.length === 0) blocks.push({ type: 'paragraph' });
  for (const marker of coverMarkers) {
    const block = blocks[marker.index];
    if (block) block.attrs = { ...block.attrs, ...marker.attrs };
  }
  for (const marker of arrangeMarkers) {
    const block = blocks[marker.index];
    if (block) block.attrs = { ...block.attrs, arrange: marker.arrange };
  }
  return { doc: { type: 'doc', content: blocks }, unsupported: [...unsupported] };
}

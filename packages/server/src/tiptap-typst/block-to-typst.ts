import { arrangeTypst } from '@dockflow/client/lib/document/arrange-typst';
import { bibliographyEntries } from '@dockflow/client/lib/document/bibliography-entries';
import { buildAuthorities } from '@dockflow/client/lib/document/build-authorities';
import { buildIndex } from '@dockflow/client/lib/document/build-index';
import { chartToText } from '@dockflow/client/lib/document/chart-to-text';
import { collectAuthorityMarks } from '@dockflow/client/lib/document/collect-authority-marks';
import { collectCaptions } from '@dockflow/client/lib/document/collect-captions';
import { collectIndexMarks } from '@dockflow/client/lib/document/collect-index-marks';
import { coverTemplate } from '@dockflow/client/lib/document/cover-template';
import { documentNodeText } from '@dockflow/client/lib/document/document-node-text';
import { drawingTypst } from '@dockflow/client/lib/document/drawing-typst';
import { normalizeTextObject, textObjectToText } from '@dockflow/client/lib/document/insert-text';
import { isDefaultArrange } from '@dockflow/client/lib/document/is-default-arrange';
import { normalizeChart } from '@dockflow/client/lib/document/normalize-chart';
import { normalizeDocumentDrawing } from '@dockflow/client/lib/document/normalize-document-drawing';
import { normalizeDocumentShape } from '@dockflow/client/lib/document/normalize-document-shape';
import { normalizeObjectArrange } from '@dockflow/client/lib/document/normalize-object-arrange';
import { normalizeParagraphFormat } from '@dockflow/client/lib/document/normalize-paragraph-format';
import { normalizeTocOptions } from '@dockflow/client/lib/document/normalize-toc-options';
import { normalizeSmartArt, smartArtToText } from '@dockflow/client/lib/document/smartart';
import { normalizeStyleId, typstStyleFunction } from '@dockflow/client/lib/document/styles';
import type { TiptapNode } from '@dockflow/client/lib/document-types';
import { coverMarker } from './cover-marker';
import { escapeTypst } from './escape-typst';
import { getActiveCatalogue } from './get-active-catalogue';
import { getActiveDocument } from './get-active-document';
import { inlineToTypst } from './inline-to-typst';
import { inlinesToTypst } from './inlines-to-typst';
import { listToTypst } from './list-to-typst';
import { nextHeadingLabel } from './next-heading-label';
import { paragraphFormatted } from './paragraph-formatted';
import { tableToTypst } from './table-to-typst';

/** Arrange marker (round-trip) + Typst wrap clause around an object. */
function arranged(node: TiptapNode, body: string): string {
  const arrange = normalizeObjectArrange(node.attrs?.arrange);
  if (isDefaultArrange(arrange)) return body;
  const lines = body.split('\n');
  const markers: string[] = [];
  while (lines[0]?.startsWith('// dockflow-')) markers.push(lines.shift() as string);
  return [
    `// dockflow-arrange: ${JSON.stringify(arrange)}`,
    ...markers,
    arrangeTypst(arrange, lines.join('\n')),
  ].join('\n');
}

export function blockToTypst(node: TiptapNode, unsupported: Set<string>, depth: number): string {
  switch (node.type) {
    case 'paragraph': {
      const body = inlinesToTypst(node, unsupported);
      const marker = coverMarker(node);
      if (!body) {
        const format = normalizeParagraphFormat(node.attrs);
        if (node.attrs?.coverField === 'spacer' && marker) {
          const pageBreak = format.pageBreakBefore ? '#pagebreak()\n' : '';
          return `${pageBreak}${marker}\n#v(${format.spaceBeforePt ?? 0}pt)`;
        }
        if (node.attrs?.coverField === 'rule' && marker) {
          const colour = format.borderColor ?? coverTemplate(node.attrs?.coverTemplate).accent;
          const width = format.borderWidthPt ?? 2.25;
          return `${marker}\n#line(length: 100%, stroke: ${width}pt + rgb("${colour}"))`;
        }
        // Blank page / page break: an empty page-break-before
        // paragraph is one Typst page break.
        if (format.pageBreakBefore) return '#pagebreak()';
        return '';
      }
      const styleId = normalizeStyleId(node.attrs?.styleId, 'paragraph', getActiveCatalogue());
      const normalOverridden = getActiveCatalogue().some(
        (style) => style.id === 'normal' && style.custom,
      );
      const styled =
        styleId && (styleId !== 'normal' || normalOverridden) && !/^heading-[1-6]$/.test(styleId)
          ? `#${typstStyleFunction(styleId)}[${body}]`
          : body;
      const formatted = paragraphFormatted(node, styled);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      // Heading label so place hyperlinks / cross-references resolve.
      const label = nextHeadingLabel(documentNodeText(node).trim());
      const formatted = paragraphFormatted(
        node,
        `${'='.repeat(level)} ${inlinesToTypst(node, unsupported)} <${label}>`,
      );
      const marker = coverMarker(node);
      return marker ? `${marker}\n${formatted}` : formatted;
    }
    case 'blockquote': {
      const body = (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
      return `#quote(block: true)[${body}]`;
    }
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return listToTypst(node, unsupported, depth);
    case 'codeBlock': {
      const language = String(node.attrs?.language ?? '');
      const code = (node.content ?? []).map((child) => child.text ?? '').join('');
      return `\`\`\`${language}\n${code}\n\`\`\``;
    }
    case 'horizontalRule':
      return '#line(length: 100%)';
    case 'image':
      return arranged(node, inlineToTypst(node, unsupported));
    case 'documentShape': {
      // Shape/icon: marker carries the full model for round-trip;
      // the box fallback shows text in a bordered box in PDF.
      const shape = normalizeDocumentShape(node.attrs?.shape);
      const fill =
        shape.fillKind === 'solid' || shape.fillKind === 'gradient'
          ? `, fill: rgb("${shape.fill}")`
          : '';
      const label = shape.text || shape.altText || shape.shapeId;
      return arranged(
        node,
        `// dockflow-shape: ${JSON.stringify(shape)}\n` +
          `#box(width: ${shape.widthCm}cm, height: ${shape.heightCm}cm, ` +
          `stroke: ${shape.outlineWidthPt}pt + rgb("${shape.outline}")${fill}, inset: ${shape.marginCm}cm)` +
          `[#align(center + horizon)[${escapeTypst(label)}]]`,
      );
    }
    case 'documentDrawing': {
      // Drawing canvas: marker carries the full ink model for
      // round-trip; the box fallback draws real ink curves in PDF.
      const drawing = normalizeDocumentDrawing(node.attrs?.drawing);
      return arranged(
        node,
        `// dockflow-drawing: ${JSON.stringify(drawing)}\n${drawingTypst(drawing)}`,
      );
    }
    case 'documentSmartArt': {
      // SmartArt: marker carries the full model for round-trip; the
      // box fallback lists the text-pane outline in PDF.
      const graphic = normalizeSmartArt(node.attrs?.smartart);
      return arranged(
        node,
        `// dockflow-smartart: ${JSON.stringify(graphic)}\n` +
          `#box(width: ${graphic.widthCm}cm, height: ${graphic.heightCm}cm, ` +
          `stroke: 1pt + rgb("#2f5597"), inset: 0.3cm)` +
          `[${escapeTypst(smartArtToText(graphic).replaceAll('\t', '  ')).replaceAll('\n', ' \\ ')}]`,
      );
    }
    case 'documentChart': {
      // Chart: marker carries the full model for round-trip; the
      // box fallback lists title + data table in PDF.
      const chart = normalizeChart(node.attrs?.chart);
      return arranged(
        node,
        `// dockflow-chart: ${JSON.stringify(chart)}\n` +
          `#box(width: ${chart.widthCm}cm, height: ${chart.heightCm}cm, ` +
          `stroke: 1pt + rgb("#4472c4"), inset: 0.3cm)` +
          `[${escapeTypst(chartToText(chart)).replaceAll('\n', ' \\ ')}]`,
      );
    }
    case 'documentTextBox': {
      // Text object: marker carries the full model for round-trip;
      // the box fallback shows its text in PDF.
      const object = normalizeTextObject(node.attrs?.object);
      const fill =
        object.fillKind === 'solid' || object.fillKind === 'gradient'
          ? `, fill: rgb("${object.fill}")`
          : '';
      const stroke =
        object.outlineWidthPt > 0
          ? `stroke: ${object.outlineWidthPt}pt + rgb("${object.outline}"), `
          : '';
      return (
        `// dockflow-text-object: ${JSON.stringify(object)}\n` +
        `#box(width: ${object.widthCm}cm, height: ${object.heightCm}cm, ` +
        `${stroke}inset: ${object.marginTopCm}cm${fill})` +
        `[${escapeTypst(textObjectToText(object)).replaceAll('\n', ' \\ ')}]`
      );
    }
    case 'documentToc': {
      const options = normalizeTocOptions(node.attrs?.options);
      const depth = Math.min(6, options.levels);
      return `// dockflow-toc: ${JSON.stringify(options)}\n#outline(title: [${escapeTypst(options.title)}], depth: ${depth})`;
    }
    case 'documentCaption': {
      const root = getActiveDocument();
      const captions = root ? collectCaptions(root) : [];
      const caption = captions.find(
        (c) =>
          c.label === String(node.attrs?.label ?? 'Figure') &&
          c.text === String(node.attrs?.text ?? ''),
      );
      const display = caption?.display ?? String(node.attrs?.text ?? '');
      return `// dockflow-caption: ${JSON.stringify(node.attrs ?? {})}\n#align(center)[#emph[${escapeTypst(display)}]]`;
    }
    case 'documentBibliography': {
      const root = getActiveDocument();
      const opts = (node.attrs?.options ?? {}) as { style?: string; title?: string };
      const style = (
        ['apa', 'mla', 'chicago', 'harvard', 'ieee', 'turabian'].includes(opts.style ?? '')
          ? opts.style
          : 'apa'
      ) as never;
      const entries = root ? bibliographyEntries(root, style) : [];
      const lines = entries.map((e) => escapeTypst(e.text)).join(' \\ \n');
      return `// dockflow-bibliography: ${JSON.stringify(opts)}\n= ${escapeTypst(opts.title ?? 'Bibliography')}\n${lines}`;
    }
    case 'documentIndex': {
      const root = getActiveDocument();
      const entries = root ? buildIndex(collectIndexMarks(root)) : [];
      const lines = entries
        .flatMap((e) => [
          `${escapeTypst(e.main)}${e.crossReference ? `, ${escapeTypst(e.crossReference)}` : ''}`,
          ...e.subentries.map((sub) => `#h(1em)${escapeTypst(sub.sub)}`),
        ])
        .join(' \\ \n');
      return `// dockflow-index: ${JSON.stringify(node.attrs?.options ?? {})}\n= Index\n${lines}`;
    }
    case 'documentAuthorities': {
      const root = getActiveDocument();
      const groups = root ? buildAuthorities(collectAuthorityMarks(root)) : [];
      const lines = groups
        .flatMap((g) => [
          `== ${escapeTypst(g.category)}`,
          ...g.entries.map((e) => `${escapeTypst(e.citation)}${e.passim ? ', passim' : ''}`),
        ])
        .join('\n\n');
      return `// dockflow-authorities: ${JSON.stringify(node.attrs?.options ?? {})}\n= Table of Authorities\n\n${lines}`;
    }
    case 'table':
      return tableToTypst(node, unsupported);
    default:
      unsupported.add(node.type);
      return (node.content ?? [])
        .map((child) => blockToTypst(child, unsupported, depth))
        .filter(Boolean)
        .join('\n\n');
  }
}

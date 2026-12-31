import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  createDocument,
  fillItem,
  newId,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parseXmp } from '@dockflow/plugin-vector/functions/illustrator/prepress';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFRef,
} from 'pdf-lib';
import { z } from 'zod';
import { extractPrivateData } from './extract-private-data';
import { marksInput } from './part-01';

/** PDF read (§26): content-stream artwork extraction (paths, colour,
 * text) for foreign PDFs; Dockflow .ai files reopen losslessly from
 * private data. Conversions are itemised in the report. */
export async function importPdf(
  bytes: Uint8Array,
  name: string,
): Promise<{
  document: VectorDocument;
  report: { format: string; objects: number; conversions: string[] };
}> {
  const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const privateDoc = await extractPrivateData(pdf);
  if (privateDoc) {
    return {
      document: privateDoc,
      report: {
        format: 'ai',
        objects: privateDoc.nodes.length,
        conversions: ['PDF-compatible AI reopened losslessly from Dockflow private editing data'],
      },
    };
  }
  const doc = createDocument(name);
  const conversions: string[] = [];
  const nodes: VectorNode[] = [];
  const page = pdf.getPage(0);
  const { width, height } = page.getSize();
  doc.artboards = [{ id: newId('artboard'), name: 'Artboard 1', x: 0, y: 0, width, height }];
  if (pdf.getPageCount() > 1)
    conversions.push(`Imported page 1 of ${pdf.getPageCount()} (multi-page placement pending)`);
  const contents = page.node.Contents();
  const streams: PDFRawStream[] = [];
  const collect = (value: unknown) => {
    const looked = pdf.context.lookup(value as PDFRef);
    if (looked instanceof PDFRawStream) streams.push(looked);
    else if (looked instanceof PDFArray) for (const entry of looked.asArray()) collect(entry);
  };
  if (contents) collect(contents);
  const content = streams
    .map((stream) => {
      try {
        return new TextDecoder('latin1').decode(decodePDFRawStream(stream).decode());
      } catch (error) {
        ignoreCaughtError(
          'collect in illustrator formats',
          error,
          'malformed or absent input is an expected validation outcome',
        );
        return '';
      }
    })
    .join('\n');
  let fill = '#000000';
  let stroke = '#000000';
  let lineWidth = 1;
  let fontSize = 12;
  let textPos = { x: 0, y: 0 };
  let current: {
    closed: boolean;
    anchors: {
      point: { x: number; y: number };
      inHandle?: { x: number; y: number } | undefined;
      outHandle?: { x: number; y: number } | undefined;
      smooth?: boolean | undefined;
    }[];
  }[] = [];
  let open: (typeof current)[number] | null = null;
  const stack: number[] = [];
  const strings: string[] = [];
  const flush = (paint: 'fill' | 'stroke' | 'both') => {
    if (open) current.push(open);
    open = null;
    if (!current.length) return;
    const items = [];
    if (paint !== 'fill') items.push(strokeItem(solidPaint(stroke), lineWidth));
    if (paint !== 'stroke') items.push(fillItem(solidPaint(fill)));
    nodes.push({
      kind: 'path',
      id: newId('path'),
      name: `PDF path ${nodes.length + 1}`,
      subpaths: current,
      appearance: { items, opacity: 1 },
      visible: true,
      locked: false,
    });
    current = [];
  };
  const tokens =
    content.match(
      /\((?:\\.|[^()\\])*\)|<[0-9A-Fa-f\s]*>|\[[^\]]*\]|\/[A-Za-z0-9-]+|-?\d*\.?\d+|[A-Za-z'"*]{1,3}/g,
    ) ?? [];
  let unknown = 0;
  for (const token of tokens) {
    if (/^-?\d*\.?\d+$/.test(token)) {
      stack.push(Number(token));
      continue;
    }
    if (token.startsWith('(')) {
      strings.push(token.slice(1, -1).replace(/\\([()\\])/g, '$1'));
      continue;
    }
    if (token.startsWith('<')) {
      const hex = token.slice(1, -1).replace(/\s/g, '');
      let decoded = '';
      for (let h = 0; h + 1 < hex.length; h += 2)
        decoded += String.fromCharCode(Number.parseInt(hex.slice(h, h + 2), 16));
      if (decoded) strings.push(decoded);
      continue;
    }
    if (token.startsWith('/') || token.startsWith('[')) continue;
    const pop = (count: number) => stack.splice(Math.max(0, stack.length - count), count);
    const pt = (x: number, y: number) => ({ x, y: height - y });
    switch (token) {
      case 'm': {
        const [x, y] = pop(2);
        if (open) current.push(open);
        open = { closed: false, anchors: [{ point: pt(x ?? 0, y ?? 0) }] };
        break;
      }
      case 'l': {
        const [x, y] = pop(2);
        open?.anchors.push({ point: pt(x ?? 0, y ?? 0) });
        break;
      }
      case 'c': {
        const [x1, y1, x2, y2, x3, y3] = pop(6);
        if (open?.anchors.length) {
          open.anchors[open.anchors.length - 1]!.outHandle = pt(x1 ?? 0, y1 ?? 0);
          open.anchors.push({
            point: pt(x3 ?? 0, y3 ?? 0),
            inHandle: pt(x2 ?? 0, y2 ?? 0),
            smooth: true,
          });
        }
        break;
      }
      case 're': {
        const [x, y, w, h] = pop(4);
        if (open) current.push(open);
        const a = pt(x ?? 0, y! + h!);
        open = {
          closed: true,
          anchors: [
            { point: a },
            { point: { x: a.x + w!, y: a.y } },
            { point: { x: a.x + w!, y: a.y + h! } },
            { point: { x: a.x, y: a.y + h! } },
          ],
        };
        break;
      }
      case 'h':
        if (open) open.closed = true;
        break;
      case 'f':
      case 'f*':
        flush('fill');
        break;
      case 'S':
      case 's':
        flush('stroke');
        break;
      case 'B':
      case 'B*':
      case 'b':
        flush('both');
        break;
      case 'rg': {
        const [r, g, b] = pop(3);
        fill = `#${[r, g, b]
          .map((v) =>
            Math.round(v! * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
        break;
      }
      case 'RG': {
        const [r, g, b] = pop(3);
        stroke = `#${[r, g, b]
          .map((v) =>
            Math.round(v! * 255)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')}`;
        break;
      }
      case 'k': {
        const [c, m, y, k] = pop(4);
        const ch = (v: number) =>
          Math.round(255 * (1 - v) * (1 - k!))
            .toString(16)
            .padStart(2, '0');
        fill = `#${ch(c ?? 0)}${ch(m ?? 0)}${ch(y ?? 0)}`;
        doc.colorMode = 'cmyk';
        break;
      }
      case 'K': {
        const [c, m, y, k] = pop(4);
        const ch = (v: number) =>
          Math.round(255 * (1 - v) * (1 - k!))
            .toString(16)
            .padStart(2, '0');
        stroke = `#${ch(c ?? 0)}${ch(m ?? 0)}${ch(y ?? 0)}`;
        break;
      }
      case 'g':
      case 'G': {
        const [gray] = pop(1);
        const hex = Math.round(gray! * 255)
          .toString(16)
          .padStart(2, '0');
        if (token === 'g') fill = `#${hex}${hex}${hex}`;
        else stroke = `#${hex}${hex}${hex}`;
        break;
      }
      case 'w':
        lineWidth = pop(1)[0] ?? 1;
        break;
      case 'Tf':
        fontSize = pop(1)[0] ?? fontSize;
        break;
      case 'Td':
      case 'TD': {
        const [x, y] = pop(2);
        textPos = { x: textPos.x + x!, y: textPos.y + y! };
        break;
      }
      case 'Tm': {
        const values = pop(6);
        textPos = { x: values[4] ?? 0, y: values[5] ?? 0 };
        break;
      }
      case 'TJ':
      case 'Tj':
      case "'":
      case '"': {
        const text = strings.pop() ?? '';
        if (text)
          nodes.push({
            kind: 'text',
            id: newId('text'),
            name: text.slice(0, 32),
            text,
            x: textPos.x,
            y: height - textPos.y,
            fontSize,
            appearance: { items: [fillItem(solidPaint(fill))], opacity: 1 },
            visible: true,
            locked: false,
          });
        break;
      }
      default:
        if (
          [
            'q',
            'Q',
            'BT',
            'ET',
            'cm',
            'gs',
            'J',
            'j',
            'M',
            'd',
            'ri',
            'i',
            'W',
            'W*',
            'n',
            'Tc',
            'Tw',
            'Tz',
            'TL',
            'Tr',
            'Ts',
            'sh',
            'Do',
            'MP',
            'DP',
            'BMC',
            'BDC',
            'EMC',
            'BX',
            'EX',
          ].includes(token)
        ) {
          stack.length = 0;
        } else {
          unknown += 1;
          stack.length = 0;
        }
    }
  }
  if (unknown) conversions.push(`${unknown} unsupported PDF operator(s) skipped`);
  conversions.push(
    'Foreign PDF: artwork extracted from content stream; fonts/shadings approximated',
  );
  doc.nodes = nodes;
  const xmpRef = pdf.catalog.get(PDFName.of('Metadata'));
  const xmpStream = xmpRef ? pdf.context.lookup(xmpRef as PDFRef) : null;
  if (xmpStream instanceof PDFRawStream) {
    try {
      const xmp = new TextDecoder().decode(decodePDFRawStream(xmpStream).decode());
      doc.metadata = { ...doc.metadata, ...parseXmp(xmp) };
      conversions.push('XMP metadata read into Document Info');
    } catch {
      // Metadata is best-effort; artwork import already succeeded.
    }
  }
  void PDFDict;
  return { document: doc, report: { format: 'pdf', objects: nodes.length, conversions } };
}

export const printSettingsInput = z
  .object({
    copies: z.number().int().min(1).max(999).default(1),
    collate: z.boolean().default(true),
    reverseOrder: z.boolean().default(false),
    range: z.string().max(200).default('all'),
    ignoreArtboards: z.boolean().default(false),
    mediaWidth: z.number().min(50).max(10000).default(595),
    mediaHeight: z.number().min(50).max(10000).default(842),
    orientation: z.enum(['portrait', 'landscape']).default('portrait'),
    scaleMode: z.enum(['fit', 'custom', 'tile']).default('fit'),
    scalePercent: z.number().min(1).max(1000).default(100),
    tileOverlap: z.number().min(0).max(500).default(18),
    marks: marksInput,
    markOffset: z.number().min(0).max(200).default(18),
    useDocumentBleed: z.boolean().default(true),
    output: z.enum(['composite', 'separations']).default('composite'),
    convertSpotToProcess: z.boolean().default(false),
    overprint: z.enum(['preserve', 'discard', 'simulate']).default('preserve'),
    flattener: z.enum(['high', 'medium', 'low']).default('high'),
    placement: z
      .enum([
        'top-left',
        'top-center',
        'top-right',
        'middle-left',
        'center',
        'middle-right',
        'bottom-left',
        'bottom-center',
        'bottom-right',
      ])
      .default('center'),
    placementOffsetX: z.number().min(-5000).max(5000).default(0),
    placementOffsetY: z.number().min(-5000).max(5000).default(0),
    tileMode: z.enum(['imageable', 'full']).default('full'),
    imageableMargin: z.number().min(0).max(500).default(36),
    overprintBlack: z.boolean().default(false),
    screening: z
      .object({
        mode: z.enum(['host', 'in-rip']).default('in-rip'),
        resolutionDpi: z.number().min(72).max(9600).default(2400),
        frequencyLpi: z.number().min(10).max(600).default(150),
        angleOffset: z.number().min(-180).max(180).default(0),
        spotFunction: z
          .enum(['round', 'diamond', 'ellipse', 'line', 'square', 'cross'])
          .default('round'),
      })
      .prefault({}),
    emulsion: z.enum(['up', 'down']).default('up'),
    polarity: z.enum(['positive', 'negative']).default('positive'),
    printerResolutionDpi: z.number().min(72).max(9600).default(2400),
  })
  .prefault({});

import {
  degrees,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  rgb,
} from 'pdf-lib';

/**
 * Client-side PDF manipulation with pdf-lib (no server round-trip; the
 * bytes already live in the panel). Used by the Document panel's PDF
 * tools drawer and by scripts/document-smoke.ts.
 *
 * Redaction, honestly: pdf-lib cannot delete glyphs from a content
 * stream. Two levels are provided —
 *  1. `redactCover` draws opaque boxes. The underlying text is STILL in
 *     the file and extractable. Visual only; never share as "redacted".
 *  2. `redactRasterized` replaces each redacted page with a raster image
 *     (rendered by pdf.js in the panel with the boxes painted in), so
 *     the page's text/vector content is genuinely gone. Trade-off: the
 *     whole page becomes an image (no selectable text, larger file).
 * The panel uses (2) and says so in the UI.
 */

export interface PdfFormField {
  name: string;
  type: 'text' | 'checkbox' | 'radio' | 'dropdown' | 'option-list' | 'other';
  value: string;
  options?: string[];
  readOnly: boolean;
}

export async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

/** Merge several PDFs into one, in order. */
export async function mergePdfs(parts: Uint8Array[]): Promise<Uint8Array> {
  if (parts.length === 0) throw new Error('Nothing to merge');
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(part, { ignoreEncryption: true });
    const pages = await out.copyPages(src, src.getPageIndices());
    for (const page of pages) out.addPage(page);
  }
  return out.save();
}

/**
 * Rebuild a PDF with pages in the given 1-based order. Reordering,
 * deleting (omit pages) and duplicating are all this one operation.
 */
export async function reorderPdfPages(bytes: Uint8Array, order: number[]): Promise<Uint8Array> {
  if (order.length === 0) throw new Error('A document needs at least one page');
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const count = src.getPageCount();
  for (const page of order) {
    if (page < 1 || page > count) throw new Error(`Page ${page} out of range 1-${count}`);
  }
  const out = await PDFDocument.create();
  const pages = await out.copyPages(
    src,
    order.map((page) => page - 1),
  );
  for (const page of pages) out.addPage(page);
  return out.save();
}

/** Extract a page range ("1-3,5") into a new PDF (split). */
export function parsePageRange(range: string, total: number): number[] {
  const pages: number[] = [];
  for (const part of range.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(trimmed);
    if (!m) throw new Error(`Invalid page range: ${trimmed}`);
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to > total || to < from) {
      throw new Error(`Page range ${trimmed} out of bounds (1-${total})`);
    }
    for (let page = from; page <= to; page += 1) pages.push(page);
  }
  if (pages.length === 0) throw new Error('Empty page range');
  return pages;
}

export async function splitPdf(bytes: Uint8Array, range: string): Promise<Uint8Array> {
  const total = await pdfPageCount(bytes);
  return reorderPdfPages(bytes, parsePageRange(range, total));
}

/** Rotate one page (1-based) by a multiple of 90 degrees. */
export async function rotatePdfPage(
  bytes: Uint8Array,
  pageNumber: number,
  deltaDegrees: number,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const page = doc.getPage(pageNumber - 1);
  page.setRotation(degrees((((page.getRotation().angle + deltaDegrees) % 360) + 360) % 360));
  return doc.save();
}

// ---------------------------------------------------------------------------
// AcroForm
// ---------------------------------------------------------------------------

export async function listPdfFormFields(bytes: Uint8Array): Promise<PdfFormField[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const fields: PdfFormField[] = [];
  for (const field of doc.getForm().getFields()) {
    const base = { name: field.getName(), readOnly: field.isReadOnly() };
    if (field instanceof PDFTextField) {
      fields.push({ ...base, type: 'text', value: field.getText() ?? '' });
    } else if (field instanceof PDFCheckBox) {
      fields.push({ ...base, type: 'checkbox', value: field.isChecked() ? 'true' : 'false' });
    } else if (field instanceof PDFRadioGroup) {
      fields.push({
        ...base,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      });
    } else if (field instanceof PDFDropdown) {
      fields.push({
        ...base,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    } else if (field instanceof PDFOptionList) {
      fields.push({
        ...base,
        type: 'option-list',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      });
    } else {
      fields.push({ ...base, type: 'other', value: '' });
    }
  }
  return fields;
}

export async function fillPdfForm(
  bytes: Uint8Array,
  values: Record<string, string>,
  flatten = false,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  for (const [name, value] of Object.entries(values)) {
    const field = form.getFieldMaybe(name);
    if (!field) continue;
    if (field instanceof PDFTextField) field.setText(value);
    else if (field instanceof PDFCheckBox) {
      if (value === 'true') field.check();
      else field.uncheck();
    } else if (field instanceof PDFRadioGroup) {
      if (value) field.select(value);
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      if (value) field.select(value);
    }
  }
  if (flatten) form.flatten();
  return doc.save();
}

// ---------------------------------------------------------------------------
// Redaction
// ---------------------------------------------------------------------------

export interface RedactRect {
  /** 1-based page. */
  page: number;
  /** Page-relative fractions (0..1), origin top-left as displayed. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Visual cover only — underlying text remains extractable. See header. */
export async function redactCover(bytes: Uint8Array, rects: RedactRect[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  for (const rect of rects) {
    const page = doc.getPage(rect.page - 1);
    const { width, height } = page.getSize();
    page.drawRectangle({
      x: rect.x * width,
      // pdf-lib origin is bottom-left; rects are top-left fractions.
      y: height - (rect.y + rect.h) * height,
      width: rect.w * width,
      height: rect.h * height,
      color: rgb(0, 0, 0),
    });
  }
  return doc.save();
}

export interface RasterizedPage {
  /** 1-based page to replace. */
  page: number;
  png: Uint8Array;
  /** Page size in PDF points (preserved from the original page). */
  width: number;
  height: number;
}

/**
 * True redaction: replace redacted pages with raster images (boxes
 * already painted in by the caller), removing their text/vector layer.
 * Annotations/form widgets on replaced pages are dropped with the page.
 */
export async function redactRasterized(
  bytes: Uint8Array,
  replacements: RasterizedPage[],
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const byPage = new Map(replacements.map((entry) => [entry.page, entry]));
  const out = await PDFDocument.create();
  for (let index = 0; index < src.getPageCount(); index += 1) {
    const replacement = byPage.get(index + 1);
    if (!replacement) {
      const [page] = await out.copyPages(src, [index]);
      out.addPage(page);
      continue;
    }
    const image = await out.embedPng(replacement.png);
    const page = out.addPage([replacement.width, replacement.height]);
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: replacement.width,
      height: replacement.height,
    });
  }
  return out.save();
}

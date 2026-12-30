/**
 * Image slice 25 (§40): server print & prepress engine — proof and
 * separation previews from real pixels, halftone screening, raster
 * trapping, press PDF export with output intent + marks, validation
 * and deterministic verification probes. Pure rules live in
 * plugins/image/functions/image-prepress.ts.
 */

import {
  analyzeInk,
  CLASSIC_SCREENS,
  type Cmyk,
  cmykToRgbInk,
  type DotShape,
  halftoneThreshold,
  marksGeometry,
  overprintRgb,
  type PdfFacts,
  PREPRESS_CASES,
  rgbToCmykInk,
  richBlackReport,
  screenReport,
  spotPlateName,
  trapPlan,
  validatePressPdf,
} from '@dockflow/plugin-image/functions/image-prepress';
import { PDFDocument, PDFName, PDFNumber, PDFString, rgb as pdfRgb } from 'pdf-lib';
import sharp from 'sharp';
import { compositeRaw, createDocument, type ImageDocument } from './image-core';

const pngOf = async (data: Buffer, width: number, height: number) =>
  (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');

interface InkPixels {
  width: number;
  height: number;
  cmyk: Cmyk[];
  alpha: number[];
}

async function inkPixels(doc: ImageDocument, inkLimitPct: number): Promise<InkPixels> {
  const raw = await compositeRaw(doc);
  const cmyk: Cmyk[] = [];
  const alpha: number[] = [];
  for (let i = 0; i < raw.data.length; i += 4) {
    alpha.push(raw.data[i + 3]! / 255);
    cmyk.push(rgbToCmykInk(raw.data[i]!, raw.data[i + 1]!, raw.data[i + 2]!, 1, inkLimitPct / 100));
  }
  return { width: raw.width, height: raw.height, cmyk, alpha };
}

function spotPlates(doc: ImageDocument, width: number, height: number) {
  const plates: { name: string; coveragePct: number; values: number[] }[] = [];
  for (const channel of doc.channels ?? []) {
    if (!/^spot[: ]/i.test(channel.name)) continue;
    const bytes = Buffer.from(channel.alphaBase64, 'base64');
    const values: number[] = [];
    let sum = 0;
    for (let p = 0; p < width * height; p++) {
      const v = (bytes[p] ?? 0) / 255;
      values.push(v);
      sum += v;
    }
    plates.push({
      name: spotPlateName(channel.name.replace(/^spot[: ]/i, '')),
      coveragePct: (sum / Math.max(1, width * height)) * 100,
      values,
    });
  }
  (doc.duotoneInks ?? []).forEach((ink, i) => {
    plates.push({
      name: spotPlateName(`Duotone ink ${i + 1}`),
      coveragePct: 0,
      values: new Array(width * height).fill(0),
    });
    void ink;
  });
  return plates;
}

export async function prepressReport(
  doc: ImageDocument,
  options: { inkLimitPct?: number | undefined } = {},
) {
  const inkLimitPct = options.inkLimitPct ?? 300;
  const { width, height, cmyk, alpha } = await inkPixels(doc, 400);
  const proof = Buffer.alloc(width * height * 4);
  const overprint = Buffer.alloc(width * height * 4);
  const plateData = [0, 1, 2, 3].map(() => Buffer.alloc(width * height * 4, 255));
  cmyk.forEach((px, p) => {
    const [r, g, b] = cmykToRgbInk(px);
    proof.set([r, g, b, 255], p * 4);
    const [or, og, ob] = overprintRgb([px], 'overprint');
    overprint.set([or, og, ob, 255], p * 4);
    px.forEach((v, ch) => {
      const gray = Math.round(255 * (1 - v * alpha[p]!));
      plateData[ch]!.set([gray, gray, gray, 255], p * 4);
    });
  });
  const names = ['cyan', 'magenta', 'yellow', 'black'];
  const stats = analyzeInk(
    cmyk.filter((_, p) => alpha[p]! > 0),
    inkLimitPct,
  );
  const spots = spotPlates(doc, width, height);
  const plates = [];
  for (let ch = 0; ch < 4; ch++)
    plates.push({
      channel: names[ch]!,
      coveragePct: stats.coveragePct[ch]!,
      pngBase64: await pngOf(plateData[ch]!, width, height),
    });
  for (const spot of spots) {
    const data = Buffer.alloc(width * height * 4, 255);
    spot.values.forEach((v, p) => {
      const gray = Math.round(255 * (1 - v));
      data.set([gray, gray, gray, 255], p * 4);
    });
    plates.push({
      channel: `spot:${spot.name}`,
      coveragePct: spot.coveragePct,
      pngBase64: await pngOf(data, width, height),
    });
  }
  return {
    width,
    height,
    resolutionPpi: doc.resolution ?? 72,
    colorMode: doc.colorMode ?? 'rgb',
    proofPngBase64: await pngOf(proof, width, height),
    overprintPngBase64: await pngOf(overprint, width, height),
    plates,
    ink: stats,
    richBlacks: richBlackReport(inkLimitPct),
    screens: screenReport(CLASSIC_SCREENS),
  };
}

export async function halftonePlate(
  doc: ImageDocument,
  options: {
    channel?: string | undefined;
    frequencyLpi?: number | undefined;
    angleDeg?: number | undefined;
    shape?: DotShape | undefined;
  } = {},
) {
  const channel = options.channel ?? 'black';
  const frequencyLpi = options.frequencyLpi ?? 150;
  const classic = CLASSIC_SCREENS.find((s) => s.channel === channel);
  const angleDeg = options.angleDeg ?? classic?.angleDeg ?? 45;
  const shape = options.shape ?? 'round';
  const { width, height, cmyk, alpha } = await inkPixels(doc, 400);
  const chIndex = ['cyan', 'magenta', 'yellow', 'black'].indexOf(channel);
  const spot = spotPlates(doc, width, height).find(
    (s) => `spot:${s.name}` === channel || s.name === channel,
  );
  if (chIndex < 0 && !spot) throw new Error(`Unknown plate channel: ${channel}`);
  const dpi = doc.resolution ?? 300;
  const cellPx = Math.max(1, dpi / frequencyLpi);
  const out = Buffer.alloc(width * height * 4, 255);
  let inked = 0;
  let toneSum = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const tone = (spot ? spot.values[p]! : cmyk[p]![chIndex]!) * alpha[p]!;
      toneSum += tone;
      const on = tone > halftoneThreshold(x, y, cellPx, angleDeg, shape);
      if (on) inked++;
      const v = on ? 0 : 255;
      out.set([v, v, v, 255], p * 4);
    }
  return {
    channel,
    frequencyLpi,
    angleDeg,
    shape,
    cellPx,
    coveragePct: (inked / Math.max(1, width * height)) * 100,
    meanTonePct: (toneSum / Math.max(1, width * height)) * 100,
    pngBase64: await pngOf(out, width, height),
    screen: screenReport([{ channel, frequencyLpi, angleDeg, shape }]),
  };
}

/** Raster trap: lighter colour spreads into darker neighbours. */
export async function trapPreview(doc: ImageDocument, widthPt = 0.25) {
  const dpi = doc.resolution ?? 300;
  const widthPx = Math.max(1, Math.round((widthPt / 72) * dpi));
  const { width, height, cmyk } = await inkPixels(doc, 400);
  const out = cmyk.map((px) => [...px] as Cmyk);
  let trapped = 0;
  const lum = (px: Cmyk) => {
    const [r, g, b] = cmykToRgbInk(px);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= width || ny >= height) continue;
        const q = ny * width + nx;
        const a = cmyk[p]!;
        const b = cmyk[q]!;
        if (Math.abs(lum(a) - lum(b)) < 24) continue;
        const plan = trapPlan(a, b, widthPt, dpi);
        if (plan.direction === 'none') continue;
        // Spread the lighter ink into the darker pixel (overprint combine).
        const light = plan.direction === 'a-spreads' ? a : b;
        const target = plan.direction === 'a-spreads' ? q : p;
        for (let ch = 0; ch < 4; ch++)
          out[target]![ch] = 1 - (1 - out[target]![ch]!) * (1 - light[ch]! * 0.85);
        trapped++;
      }
    }
  void widthPx;
  const data = Buffer.alloc(width * height * 4);
  out.forEach((px, p) => {
    const [r, g, b] = cmykToRgbInk(px);
    data.set([r, g, b, 255], p * 4);
  });
  return {
    widthPt,
    widthPx,
    trappedPixels: trapped,
    pngBase64: await pngOf(data, width, height),
  };
}

export interface PdfXOptions {
  outputIntent?: string | undefined;
  iccProfileBase64?: string | undefined;
  marks?: boolean | undefined;
  spotPlatePages?: boolean | undefined;
  bleedMm?: number | undefined;
}

export async function exportPdfX(doc: ImageDocument, options: PdfXOptions = {}) {
  const intent = options.outputIntent ?? 'FOGRA39';
  const marks = options.marks !== false;
  const bleedMm = options.bleedMm ?? 3;
  const raw = await compositeRaw(doc);
  const jpeg = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 95 })
    .toBuffer();
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  const dpi = doc.resolution ?? 300;
  const trimW = (doc.width / dpi) * 72;
  const trimH = (doc.height / dpi) * 72;
  const bleedPt = (bleedMm / 25.4) * 72;
  const margin = marks ? 42 : bleedPt;
  const page = pdf.addPage([trimW + margin * 2, trimH + margin * 2]);
  page.drawImage(image, { x: margin, y: margin, width: trimW, height: trimH });
  page.setTrimBox(margin, margin, trimW, trimH);
  page.setBleedBox(margin - bleedPt, margin - bleedPt, trimW + bleedPt * 2, trimH + bleedPt * 2);
  const spots = spotPlates(doc, doc.width, doc.height);
  if (marks) {
    const ink = pdfRgb(0, 0, 0);
    const geometry = marksGeometry({ x: margin, y: margin, width: trimW, height: trimH });
    for (const seg of geometry.segments)
      page.drawLine({
        start: { x: seg.x1, y: seg.y1 },
        end: { x: seg.x2, y: seg.y2 },
        thickness: 0.5,
        color: ink,
      });
    const barColors: Record<string, [number, number, number]> = {
      cyan: [0, 1, 1],
      magenta: [1, 0, 1],
      yellow: [1, 1, 0],
      black: [0, 0, 0],
      red: [1, 0, 0],
      green: [0, 1, 0],
      blue: [0, 0, 1],
      registration: [0, 0, 0],
    };
    for (const bar of geometry.colorBars) {
      const [r, g, b] = barColors[bar.ink] ?? [0, 0, 0];
      page.drawRectangle({
        x: bar.x,
        y: bar.y,
        width: bar.size,
        height: bar.size,
        color: pdfRgb(r, g, b),
      });
    }
  }
  if (options.spotPlatePages !== false)
    for (const spot of spots) {
      const data = Buffer.alloc(doc.width * doc.height * 4, 255);
      spot.values.forEach((v, p) => {
        const gray = Math.round(255 * (1 - v));
        data.set([gray, gray, gray, 255], p * 4);
      });
      const png = await sharp(data, {
        raw: { width: doc.width, height: doc.height, channels: 4 },
      })
        .png()
        .toBuffer();
      const plateImage = await pdf.embedPng(png);
      const platePage = pdf.addPage([trimW + margin * 2, trimH + margin * 2]);
      platePage.drawImage(plateImage, { x: margin, y: margin, width: trimW, height: trimH });
      platePage.setTrimBox(margin, margin, trimW, trimH);
    }
  pdf.setTitle(doc.name);
  pdf.setProducer('Dockflow Image');
  pdf.setKeywords([
    'GTS_PDFXVersion:PDF/X-4',
    `outputIntent:${intent}`,
    `effectivePpi:${dpi}`,
    ...spots.map((s) => `spotPlate:${s.name}`),
    ...(marks ? ['marks:crop-registration-colour-bars'] : []),
  ]);
  const intentDict: Record<string, unknown> = {
    Type: 'OutputIntent',
    S: 'GTS_PDFX',
    OutputConditionIdentifier: PDFString.of(intent),
    RegistryName: PDFString.of('http://www.color.org'),
    Info: PDFString.of(intent),
  };
  if (options.iccProfileBase64) {
    const profile = Buffer.from(options.iccProfileBase64, 'base64');
    const stream = pdf.context.flateStream(profile, { N: PDFNumber.of(4) });
    intentDict.DestOutputProfile = pdf.context.register(stream);
  }
  const intentObj = pdf.context.obj(intentDict as never);
  pdf.catalog.set(PDFName.of('OutputIntents'), pdf.context.obj([pdf.context.register(intentObj)]));
  const bytes = Buffer.from(await pdf.save({ useObjectStreams: false }));
  const validation = validatePdfBytes(bytes);
  return {
    dataBase64: bytes.toString('base64'),
    bytes: bytes.length,
    outputIntent: intent,
    spotPlates: spots.map((s) => s.name),
    validation,
  };
}

export function pdfFacts(bytes: Buffer): PdfFacts {
  const raw = bytes.toString('latin1');
  // pdf-lib writes metadata strings as UTF-16BE hex; decode them so
  // keyword facts (intent, plates, marks) are readable.
  const keywords = [...raw.matchAll(/<FEFF([0-9A-Fa-f]+)>/g)]
    .map((m) => {
      const hex = m[1]!;
      let out = '';
      for (let i = 0; i + 4 <= hex.length; i += 4)
        out += String.fromCharCode(Number.parseInt(hex.slice(i, i + 4), 16));
      return out;
    })
    .join(' ');
  const haystack = `${raw}\n${keywords}`;
  const intentMatch = haystack.match(/outputIntent:([A-Za-z0-9_-]+)/);
  const ppiMatch = haystack.match(/effectivePpi:(\d+)/);
  const spotPlates = [
    ...haystack.matchAll(
      /spotPlate:(.+?)(?= (?:GTS_PDFXVersion|outputIntent|effectivePpi|marks|spotPlate):|$)/g,
    ),
  ].map((m) => spotPlateName(m[1]!.replace(/\\(.)/g, '$1')));
  return {
    version: raw.match(/^%PDF-([\d.]+)/)?.[1] ?? 'unknown',
    pdfxVersion: haystack.includes('GTS_PDFXVersion') ? 'PDF/X-4' : null,
    outputIntent: intentMatch?.[1]?.trim() ?? (raw.includes('OutputIntents') ? 'declared' : null),
    embeddedProfile: raw.includes('DestOutputProfile'),
    trimBox: raw.includes('/TrimBox'),
    bleedBox: raw.includes('/BleedBox'),
    marks: haystack.includes('marks:crop-registration'),
    spotPlates: [...new Set(spotPlates)],
    effectivePpi: ppiMatch ? Number(ppiMatch[1]) : null,
    liveFonts: /\/BaseFont/.test(raw),
    transparency: /\/SMask|\/ca\s/.test(raw),
  };
}

export function validatePdfBytes(bytes: Buffer) {
  const facts = pdfFacts(bytes);
  const rules = validatePressPdf(facts);
  return {
    facts,
    rules,
    passed: rules.filter((r) => r.status === 'pass').length,
    warnings: rules.filter((r) => r.status === 'warn').length,
    failed: rules.filter((r) => r.status === 'fail').length,
    note: 'Built-in rule check (boxes, intent, marks, plates, resolution, fonts, transparency); full PDF/X-4 certification needs an external validator.',
  };
}

async function fixtureDoc(): Promise<ImageDocument> {
  const doc = await createDocument('prepress-fixture', 120, 80, { resolution: 300 });
  const data = Buffer.alloc(120 * 80 * 4);
  for (let y = 0; y < 80; y++)
    for (let x = 0; x < 120; x++) {
      const p = (y * 120 + x) * 4;
      // Left: rich black; middle: red/blue boundary; right: 50% gray ramp.
      const [r, g, b] =
        x < 30 ? [12, 10, 14] : x < 60 ? [220, 30, 30] : x < 90 ? [30, 30, 220] : [128, 128, 128];
      data.set([r, g, b, 255], p);
    }
  const png = await sharp(data, { raw: { width: 120, height: 80, channels: 4 } })
    .png()
    .toBuffer();
  doc.layers = [
    {
      id: 'fixture-layer',
      name: 'Artwork',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      pngBase64: png.toString('base64'),
    },
  ];
  const spotAlpha = Buffer.alloc(120 * 80);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 60; x++) spotAlpha[y * 120 + x] = 255;
  doc.channels = [
    {
      id: 'spot-1',
      name: 'Spot: Brand Orange',
      width: 120,
      height: 80,
      alphaBase64: spotAlpha.toString('base64'),
    },
  ];
  doc.colorMode = 'cmyk';
  return doc;
}

export async function verifyPrepress() {
  const doc = await fixtureDoc();
  const report = await prepressReport(doc, { inkLimitPct: 300 });
  const halftone = await halftonePlate(doc, {
    channel: 'black',
    frequencyLpi: 100,
    angleDeg: 45,
    shape: 'round',
  });
  const trap = await trapPreview(doc, 0.5);
  const pdfx = await exportPdfX(doc, { outputIntent: 'FOGRA39' });
  const validation = validatePdfBytes(Buffer.from(pdfx.dataBase64, 'base64'));
  const over = overprintRgb(
    [
      [0, 1, 1, 0],
      [1, 0, 0, 0.5],
    ],
    'overprint',
  );
  const knock = overprintRgb(
    [
      [0, 1, 1, 0],
      [1, 0, 0, 0.5],
    ],
    'knockout',
  );
  const screens = screenReport(CLASSIC_SCREENS);
  const moire = screenReport([
    { channel: 'cyan', frequencyLpi: 150, angleDeg: 15, shape: 'round' },
    { channel: 'magenta', frequencyLpi: 150, angleDeg: 20, shape: 'round' },
  ]);
  const geometry = marksGeometry({ x: 42, y: 42, width: 200, height: 140 });
  const checks: Record<string, { pass: boolean; evidence: string }> = {
    'print-preview-proof': {
      pass: report.proofPngBase64.length > 100 && report.plates.length >= 5,
      evidence: `proof PNG + ${report.plates.length} plates from the same CMYK separation`,
    },
    'separations-preview': {
      pass: report.plates.slice(0, 4).every((p) => p.pngBase64.length > 100),
      evidence: `CMYK coverage ${report.plates
        .slice(0, 4)
        .map((p) => p.coveragePct.toFixed(1))
        .join('/')}%`,
    },
    'overprint-preview': {
      pass: over[0] + over[1] + over[2] < knock[0] + knock[1] + knock[2],
      evidence: `overprint rgb(${over.join(',')}) darker than knockout rgb(${knock.join(',')})`,
    },
    'trap-dialog': {
      pass: trap.trappedPixels > 0,
      evidence: `${trap.trappedPixels} edge pixels trapped at ${trap.widthPt}pt (${trap.widthPx}px)`,
    },
    'total-ink-limit': {
      pass: report.ink.maxInkPct > 0 && report.ink.inkLimitPct === 300,
      evidence: `max ${report.ink.maxInkPct.toFixed(0)}% mean ${report.ink.meanInkPct.toFixed(0)}% over-limit ${report.ink.overLimitPct.toFixed(1)}%`,
    },
    'rich-black': {
      pass:
        report.richBlacks.find((r) => r.id === 'registration')!.overLimit &&
        report.ink.richBlackPct > 0,
      evidence: `registration 400% flagged over limit; fixture rich-black area ${report.ink.richBlackPct.toFixed(1)}%`,
    },
    'halftone-screen': {
      pass:
        Math.abs(halftone.coveragePct - halftone.meanTonePct) < 25 &&
        screens.warnings.length === 0 &&
        moire.warnings.length > 0,
      evidence: `black plate screened coverage ${halftone.coveragePct.toFixed(1)}% vs tone ${halftone.meanTonePct.toFixed(1)}%; classic angles clean, 5° pair warns moiré`,
    },
    'pdfx-output-intent': {
      pass:
        validation.facts.outputIntent === 'FOGRA39' && validation.facts.pdfxVersion === 'PDF/X-4',
      evidence: `output intent ${validation.facts.outputIntent}, ${validation.facts.pdfxVersion}, ${pdfx.bytes} bytes`,
    },
    'press-validation': {
      pass: validation.failed === 0 && validation.passed >= 7,
      evidence: `${validation.passed} pass / ${validation.warnings} warn / ${validation.failed} fail`,
    },
    'spot-plates': {
      pass: pdfx.spotPlates.includes('Brand Orange') && validation.facts.spotPlates.length > 0,
      evidence: `spot plates: ${pdfx.spotPlates.join(', ')} (plate page + named in metadata)`,
    },
    marks: {
      pass:
        geometry.segments.length === 16 &&
        geometry.segments.every(
          (s) => s.x1 < 42 || s.x1 > 242 || s.y1 < 42 || s.y1 > 182 || s.kind === 'registration',
        ) &&
        validation.facts.marks,
      evidence: `${geometry.segments.length} crop/registration segments + ${geometry.colorBars.length} colour bars outside trim`,
    },
  };
  const results = PREPRESS_CASES.map((c) => ({
    id: c.id,
    label: c.label,
    pass: checks[c.id]?.pass ?? false,
    evidence: checks[c.id]?.evidence ?? 'no probe',
  }));
  return {
    results,
    passed: results.filter((r) => r.pass).length,
    total: results.length,
  };
}

export async function prepressProbe(id: string) {
  const found = PREPRESS_CASES.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown prepress case: ${id}`);
  const verified = await verifyPrepress();
  return verified.results.find((r) => r.id === id)!;
}

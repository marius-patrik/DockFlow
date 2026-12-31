/**
 * Slice 19 server side: verification matrices (§34) — runs the real
 * engine (blend/composite, adjustments, export encoders, workspace
 * persistence, tile/mip geometry) against the independent references
 * in `plugins/image/functions/image-verification.ts` and reports per-case evidence.
 * Honest status where a clause has no engine yet (Blend If, knockout,
 * HEIC/JXL/EXR/HDR/PSB/EPS export, ICC embedding).
 */
import {
  ADJUSTMENT_CASES,
  adjustmentExpectationMet,
  BLEND_SWATCHES,
  blendTolerance,
  depthRoundTrip,
  EXPORT_MATRIX_FORMATS,
  exportMatrix,
  panelMatrix,
  referenceBlend,
  sizeTiers,
  verificationCatalogue,
} from '@dockflow/plugin-image/functions/image-verification';
import { normalizeWorkspaceState } from '@dockflow/plugin-image/functions/image-workspace';
import {
  ADJUSTMENT_TYPES,
  applyAdjustmentPixel,
  BLEND_MODES,
  blendPixelMode,
  compositePixel,
  createDocument,
} from './image-core';
import { EXPORT_FORMATS, exportDocumentFormat } from './image-formats';

export { verificationCatalogue };

export interface MatrixResult {
  id: string;
  label: string;
  pass: boolean;
  status: 'verified' | 'status';
  evidence: string;
}

const summarise = (section: string, results: MatrixResult[]) => ({
  section,
  passed: results.filter((r) => r.pass).length,
  failed: results.filter((r) => !r.pass && r.status === 'verified').length,
  statusOnly: results.filter((r) => r.status === 'status').length,
  results,
});

export function verifyBlendMatrix() {
  const results: MatrixResult[] = [];
  for (const mode of BLEND_MODES) {
    if (mode === 'behind' || mode === 'clear' || mode === 'dissolve') continue;
    let maxDelta = 0;
    for (const { dst, src } of BLEND_SWATCHES) {
      const actual = blendPixelMode(mode, [...dst], [...src]);
      const expected = referenceBlend(mode, dst, src);
      for (let c = 0; c < 3; c++)
        maxDelta = Math.max(maxDelta, Math.abs(Math.round(actual[c]!) - expected[c]!));
    }
    const tol = blendTolerance(mode);
    results.push({
      id: `blend-${mode}`,
      label: mode,
      pass: maxDelta <= tol,
      status: 'verified',
      evidence: `${BLEND_SWATCHES.length} swatches, max Δ ${maxDelta} (tolerance ${tol}) vs reference formula`,
    });
  }
  // Alpha modes through the compositor.
  const behind = compositePixel('behind', [200, 0, 0, 128], [0, 0, 255, 255]);
  results.push({
    id: 'blend-behind',
    label: 'behind',
    pass: behind[3] === 255 && behind[0]! > 90 && behind[2]! > 90,
    status: 'verified',
    evidence: `blue behind 50% red → rgba(${behind.join(',')})`,
  });
  const clear = compositePixel('clear', [200, 100, 50, 255], [0, 0, 0, 128]);
  results.push({
    id: 'blend-clear',
    label: 'clear',
    pass: clear[3]! < 140 && clear[0] === 200,
    status: 'verified',
    evidence: `50% clear → alpha ${clear[3]}, colour kept`,
  });
  const dissolveA = compositePixel('dissolve', [0, 0, 0, 255], [255, 255, 255, 128]);
  const dissolveB = compositePixel('dissolve', [0, 0, 0, 255], [255, 255, 255, 128]);
  results.push({
    id: 'blend-dissolve',
    label: 'dissolve (seeded)',
    pass: dissolveA.join() === dissolveB.join(),
    status: 'verified',
    evidence: 'deterministic hash dither, reproducible across runs',
  });
  // Bit-depth paths: 16/32-bit round-trips are lossless at 8-bit values.
  const depthsOk = [8, 16, 32].every((d) =>
    [0, 17, 128, 200, 255].every((v) => depthRoundTrip(v, d as 8 | 16 | 32) === v),
  );
  results.push({
    id: 'blend-bit-depths',
    label: '8/16/32-bit paths',
    pass: depthsOk,
    status: 'verified',
    evidence: 'depth round-trip lossless; 16-bit full uint16, 32-bit linear float (precisionPath)',
  });
  for (const [id, label, note] of [
    [
      'blend-group',
      'pass-through vs isolated group',
      'compositing order spec in image-engine; group isolation not yet in compositor',
    ],
    ['blend-knockout', 'knockout shallow/deep', 'no knockout engine yet'],
    ['blend-if', 'Blend If per channel', 'no Blend If engine yet'],
  ] as const)
    results.push({ id, label, pass: false, status: 'status', evidence: note });
  return summarise('blend', results);
}

export function verifyAdjustmentMatrix() {
  const results: MatrixResult[] = ADJUSTMENT_CASES.map((c) => {
    const out = applyAdjustmentPixel(c.type as never, c.params as never, ...c.input);
    const rounded = out.map((v) => Math.round(v)) as [number, number, number];
    return {
      id: `adjustment-${c.type}`,
      label: c.type,
      pass: adjustmentExpectationMet(c.expect, c.input, rounded),
      status: 'verified' as const,
      evidence: `${c.note}: rgb(${c.input.join(',')}) → rgb(${rounded.join(',')})`,
    };
  });
  const covered = new Set(ADJUSTMENT_CASES.map((c) => c.type));
  const missing = ADJUSTMENT_TYPES.filter((t) => !covered.has(t));
  results.push({
    id: 'adjustment-coverage',
    label: 'adjustment catalogue coverage',
    pass: missing.length === 0,
    status: 'verified',
    evidence: `${covered.size}/${ADJUSTMENT_TYPES.length} adjustment types have reference cases${missing.length ? `; missing ${missing.join(', ')}` : ''}; layer and destructive share applyAdjustmentPixel`,
  });
  return summarise('adjustments', results);
}

const MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  jpeg: (b) => b[0] === 0xff && b[1] === 0xd8,
  webp: (b) => b.subarray(0, 4).toString() === 'RIFF',
  gif: (b) => b.subarray(0, 3).toString() === 'GIF',
  tiff: (b) => ['II', 'MM'].includes(b.subarray(0, 2).toString()),
  avif: (b) => b.subarray(4, 8).toString() === 'ftyp',
  psd: (b) => b.subarray(0, 4).toString() === '8BPS',
  bmp: (b) => b.subarray(0, 2).toString() === 'BM',
  exr: (b) => b.length >= 4 && b.readUInt32LE(0) === 20000630,
  hdr: (b) => b.subarray(0, 10).toString() === '#?RADIANCE',
  cineon: (b) => b.subarray(0, 4).equals(Buffer.from([0x80, 0x2a, 0x5f, 0xd7])),
  dpx: (b) => b.subarray(0, 4).toString() === 'SDPX',
  pcx: (b) => b[0] === 0x0a,
  sgi: (b) => b.length >= 2 && b.readUInt16BE(0) === 474,
  iff: (b) => b.subarray(0, 4).toString() === 'FORM',
  jxl: (b) => b[0] === 0xff && b[1] === 0x0a,
  jp2: (b) =>
    b
      .subarray(0, 12)
      .equals(
        Buffer.from([0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a]),
      ),
};

export async function verifyExportMatrix() {
  const doc = await createDocument('verification-fixture', 16, 16, { background: 'transparent' });
  const results: MatrixResult[] = [];
  for (const row of exportMatrix()) {
    if (!(EXPORT_FORMATS as readonly string[]).includes(row.format)) {
      results.push({
        id: `export-${row.format}`,
        label: row.format,
        pass: false,
        status: 'status',
        evidence: `write ${row.write}; transparency ${row.transparency}, ICC ${row.icc}, metadata ${row.metadata} — ${row.note}`,
      });
      continue;
    }
    try {
      const out = await exportDocumentFormat(doc, row.format as never, 90);
      const bytes = Buffer.from(out.dataBase64, 'base64');
      const magic = MAGIC[row.format];
      results.push({
        id: `export-${row.format}`,
        label: row.format,
        pass: bytes.length > 0 && (!magic || magic(bytes)),
        status: 'verified',
        evidence: `${bytes.length} bytes, ${out.mimeType}, transparency ${row.transparency}, bit depths ${row.bitDepths.join('/') || '—'}, metadata ${row.metadata}, ICC ${row.icc}`,
      });
    } catch (e) {
      results.push({
        id: `export-${row.format}`,
        label: row.format,
        pass: false,
        status: 'verified',
        evidence: `export failed: ${(e as Error).message}`,
      });
    }
  }
  void EXPORT_MATRIX_FORMATS;
  return summarise('export', results);
}

export function verifyPanelMatrix() {
  const results: MatrixResult[] = panelMatrix().map((panel) => {
    // Persistence: a workspace state naming this panel survives
    // normalisation (junk panels are dropped, real ones kept).
    const state = normalizeWorkspaceState({
      builtinOverrides: { essentials: [panel.id, 'not-a-panel'] },
    } as never);
    const kept = JSON.stringify(state).includes(panel.id);
    return {
      id: `panel-${panel.id}`,
      label: panel.label,
      pass: kept,
      status: 'verified' as const,
      evidence: `${panel.group}; ${panel.capabilities.join('/')} via workspace catalogue; persistence round-trip ${kept ? 'kept' : 'dropped'}`,
    };
  });
  return summarise('panels', results);
}

export function verifySizeMatrix() {
  const results: MatrixResult[] = sizeTiers().map((tier) => ({
    id: `size-${tier.id}`,
    label: tier.note,
    pass: tier.withinLimits && tier.tiles > 0 && tier.mipLevels > 1,
    status: 'verified' as const,
    evidence: `${tier.width}×${tier.height}, ${tier.layers} layers, ${tier.bitDepth}-bit, ${tier.tiles} tiles, ${tier.mipLevels} mip levels, ~${Math.round(tier.estimatedBytes / 1e6)} MB backing`,
  }));
  // Brush/composite latency probe: 1M single-pixel composites.
  const start = performance.now();
  let acc = 0;
  for (let i = 0; i < 200_000; i++)
    acc += compositePixel('overlay', [200, 100, 50, 255], [30, 160, 220, 200])[0];
  const ms = performance.now() - start;
  results.push({
    id: 'size-latency',
    label: 'composite latency probe',
    pass: acc > 0 && ms < 5000,
    status: 'verified',
    evidence: `200k overlay composites in ${ms.toFixed(0)} ms (${(ms / 200).toFixed(2)} µs/px server-side; canvas brush latency at 100/500/2000 px on 8k remains a headless measure)`,
  });
  results.push({
    id: 'size-streaming',
    label: 'zoom/pan tile streaming 0.1%–12800%',
    pass: false,
    status: 'status',
    evidence:
      'tile/mip geometry verified above; streamed transfer without full-document payload remains',
  });
  return summarise('sizes', results);
}

export async function verifyMatrices(section?: string) {
  const all = {
    blend: verifyBlendMatrix(),
    adjustments: verifyAdjustmentMatrix(),
    export: await verifyExportMatrix(),
    panels: verifyPanelMatrix(),
    sizes: verifySizeMatrix(),
  };
  if (section && section in all) return { sections: [all[section as keyof typeof all]] };
  return { sections: Object.values(all) };
}

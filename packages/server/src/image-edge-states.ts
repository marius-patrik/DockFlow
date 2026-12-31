/**
 * Image slice 24 (§39): server edge-state engine — real PSD salvage,
 * document health decoding from pixels, and deterministic verification
 * probes. Pure decisions live in plugins/image/functions/image-edge-states.ts.
 */
import { createHash } from 'node:crypto';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  conflictPlan,
  diagnoseOpen,
  documentHealth,
  EDGE_CASES,
  guardBrush,
  guardEdit,
  guardFilterOnLayer,
  guardSelection,
  type HealthFinding,
  historyEdge,
  jobRetryPlan,
  type OpenDiagnosis,
  offlineQueuePlan,
  saveFailurePlan,
} from '@dockflow/plugin-image/functions/image-edge-states';
import { readPsd } from 'ag-psd';
import sharp from 'sharp';
import { ensureAgPsdCanvas } from './ensure-ag-psd-canvas';
import {
  createDocument,
  type ImageDocument,
  type ImageLayer,
  importImage,
  newId,
  openPsd,
  savePsd,
} from './image-core';

/** Fonts the type engine can render without substitution. */
export const KNOWN_FONTS = [
  'Inter',
  'Arial',
  'Helvetica',
  'Georgia',
  'Times New Roman',
  'Courier New',
  'Verdana',
  'sans-serif',
  'serif',
  'monospace',
];

export interface RecoverResult {
  diagnosis: OpenDiagnosis;
  doc: ImageDocument | null;
  salvaged: 'full' | 'layers' | 'composite' | 'header-only' | 'none';
}

const layerFromRaw = async (
  name: string,
  width: number,
  height: number,
  data: Uint8ClampedArray,
  left = 0,
  top = 0,
  canvasWidth = width,
  canvasHeight = height,
): Promise<ImageLayer> => {
  const png = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels: 4 },
  })
    .png()
    .toBuffer();
  const full =
    width === canvasWidth && height === canvasHeight && left === 0 && top === 0
      ? png
      : await sharp({
          create: {
            width: canvasWidth,
            height: canvasHeight,
            channels: 4,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
          },
        })
          .composite([{ input: png, left, top }])
          .png()
          .toBuffer();
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    pngBase64: full.toString('base64'),
  };
};

/**
 * Open with recovery: diagnose first; a truncated PSD walks the salvage
 * ladder (full decode → layers without composite → composite without
 * layers → header-only transparent document, stated plainly). Refusals
 * return doc: null with the diagnosis choices — never a throw for a
 * merely-corrupt file.
 */
export async function recoverOpen(name: string, buffer: Buffer): Promise<RecoverResult> {
  const diagnosis = diagnoseOpen(name, buffer);
  if (diagnosis.verdict === 'refuse') return { diagnosis, doc: null, salvaged: 'none' };
  const recoveredName = `${name.replace(/\.[^.]+$/, '')} (recovered)`;
  if (diagnosis.format !== 'psd' && diagnosis.format !== 'psb') {
    try {
      const doc = await importImage(name, buffer);
      return { diagnosis, doc, salvaged: 'full' };
    } catch (e) {
      return {
        diagnosis: {
          ...diagnosis,
          verdict: 'refuse',
          message: `“${name}” could not be decoded: ${(e as Error).message}`,
          choices: ['Choose another file', 'Cancel'],
        },
        doc: null,
        salvaged: 'none',
      };
    }
  }
  // PSD ladder.
  try {
    const doc = await openPsd(diagnosis.verdict === 'open' ? name : recoveredName, buffer);
    return { diagnosis, doc, salvaged: 'full' };
  } catch {
    /* fall through to salvage */
  }
  const header = diagnosis.psd;
  if (!header) return { diagnosis, doc: null, salvaged: 'none' };
  try {
    ensureAgPsdCanvas();
    const psd = readPsd(buffer, {
      skipThumbnail: true,
      useImageData: true,
      skipCompositeImageData: true,
    });
    const layers: ImageLayer[] = [];
    const walk = async (children: typeof psd.children): Promise<void> => {
      for (const child of children ?? []) {
        if (child.children) {
          await walk(child.children);
          continue;
        }
        if (child.imageData)
          layers.push(
            await layerFromRaw(
              child.name ?? 'Layer',
              child.imageData.width,
              child.imageData.height,
              new Uint8ClampedArray(child.imageData.data),
              child.left ?? 0,
              child.top ?? 0,
              psd.width,
              psd.height,
            ),
          );
      }
    };
    await walk(psd.children);
    if (layers.length)
      return {
        diagnosis,
        salvaged: 'layers',
        doc: {
          id: newId(),
          name: recoveredName,
          width: psd.width,
          height: psd.height,
          layers,
          updatedAt: new Date().toISOString(),
          metadata: { description: `Recovered from truncated PSD: ${diagnosis.message}` },
        },
      };
  } catch {
    /* fall through */
  }
  try {
    ensureAgPsdCanvas();
    const psd = readPsd(buffer, {
      skipThumbnail: true,
      useImageData: true,
      skipLayerImageData: true,
    });
    if (psd.imageData)
      return {
        diagnosis,
        salvaged: 'composite',
        doc: {
          id: newId(),
          name: recoveredName,
          width: psd.width,
          height: psd.height,
          layers: [
            await layerFromRaw(
              'Background (recovered composite)',
              psd.imageData.width,
              psd.imageData.height,
              new Uint8ClampedArray(psd.imageData.data),
            ),
          ],
          updatedAt: new Date().toISOString(),
          metadata: { description: `Recovered composite from truncated PSD: ${diagnosis.message}` },
        },
      };
  } catch {
    /* fall through */
  }
  const doc = await createDocument(recoveredName, header.width, header.height, {
    background: 'transparent',
  });
  doc.layers = [
    {
      ...doc.layers[0]!,
      name: 'Recovered (no pixels salvaged)',
      altText: diagnosis.message,
    },
  ];
  doc.metadata = { description: `Header-only recovery: ${diagnosis.message}` };
  return { diagnosis, doc, salvaged: 'header-only' };
}

/* ---------------- document health from real pixels ---------------- */

export async function healthReport(
  doc: ImageDocument,
  workingProfile = 'srgb',
): Promise<{ findings: HealthFinding[]; layersChecked: number }> {
  const layers = [];
  let maxTotalInkPercent: number | undefined;
  for (const layer of doc.layers) {
    let alphaCoverage: number | undefined;
    try {
      const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let covered = 0;
      const pixels = info.width * info.height;
      for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) covered++;
      alphaCoverage = pixels ? covered / pixels : 0;
      if (doc.colorMode === 'cmyk') {
        // Naive RGB→CMYK total ink from the rendered pixels.
        for (let i = 0; i + 3 < data.length; i += 4) {
          const r = (data[i] ?? 0) / 255;
          const g = (data[i + 1] ?? 0) / 255;
          const b = (data[i + 2] ?? 0) / 255;
          const k = 1 - Math.max(r, g, b);
          const total =
            k >= 1
              ? 100
              : ((1 - r - k) / (1 - k) + (1 - g - k) / (1 - k) + (1 - b - k) / (1 - k) + k) * 100;
          if (maxTotalInkPercent == null || total > maxTotalInkPercent) maxTotalInkPercent = total;
        }
      }
    } catch (error) {
      ignoreCaughtError(
        'health report in image edge states',
        error,
        'alpha coverage is optional report metadata',
      );
      alphaCoverage = undefined;
    }
    layers.push({
      id: layer.id,
      name: layer.name,
      kind: layer.kind,
      locked: layer.locked,
      visible: layer.visible,
      alphaCoverage,
      fontFamily: layer.text?.fontFamily,
      placedLinked: layer.placed?.linked,
      placedSourceRef: layer.placed?.sourceRef,
      placedSourceHash: layer.placed?.sourceHash,
    });
  }
  const findings = documentHealth({
    name: doc.name,
    width: doc.width,
    height: doc.height,
    layers,
    colorMode: doc.colorMode,
    bitDepth: doc.bitDepth,
    profile: doc.profile,
    workingProfile,
    knownFonts: KNOWN_FONTS,
    maxTotalInkPercent,
  });
  return { findings, layersChecked: doc.layers.length };
}

/* ---------------- conflict plan over real documents ---------------- */

const layerHash = (layer: ImageLayer) =>
  createHash('sha256').update(layer.pngBase64).digest('hex').slice(0, 16);

export function conflictPlanForDocs(local: ImageDocument, remote: ImageDocument) {
  return conflictPlan(
    local.layers.map((l) => ({ id: l.id, name: l.name, hash: layerHash(l) })),
    remote.layers.map((l) => ({ id: l.id, name: l.name, hash: layerHash(l) })),
  );
}

/* ---------------- verification probes ---------------- */

export interface EdgeProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

async function probe(id: string): Promise<EdgeProbeResult> {
  const ok = (evidence: string): EdgeProbeResult => ({ id, pass: true, evidence });
  const bad = (evidence: string): EdgeProbeResult => ({ id, pass: false, evidence });
  switch (id) {
    case 'corrupt-psd': {
      const doc = await createDocument('probe', 16, 12);
      const psd = await savePsd(doc);
      const truncated = Buffer.from(psd.subarray(0, Math.floor(psd.length * 0.9)));
      const diagnosis = diagnoseOpen('probe.psd', truncated);
      const recovered = await recoverOpen('probe.psd', truncated);
      const garbage = diagnoseOpen('x.psd', Buffer.from('not a psd at all, honestly'));
      return diagnosis.verdict === 'open-recovered' &&
        recovered.doc &&
        recovered.salvaged !== 'none' &&
        garbage.verdict === 'refuse'
        ? ok(
            `truncated PSD diagnosed open-recovered, salvaged=${recovered.salvaged} layers=${recovered.doc.layers.length}; garbage refused`,
          )
        : bad(
            `diagnosis=${diagnosis.verdict} salvaged=${recovered.salvaged} garbage=${garbage.verdict}`,
          );
    }
    case 'unsupported-feature': {
      const psb = diagnoseOpen('big.psb', Buffer.from([0x38, 0x42, 0x50, 0x53, 0, 2]));
      const unknown = diagnoseOpen('mystery.xyz', Buffer.from([1, 2, 3, 4]));
      return psb.verdict === 'refuse' && unknown.verdict === 'refuse'
        ? ok(`PSB refused with registry note; unknown format refused`)
        : bad(`psb=${psb.verdict} unknown=${unknown.verdict}`);
    }
    case 'missing-linked-file':
    case 'missing-font':
    case 'profile-mismatch': {
      const findings = documentHealth({
        name: 'probe',
        width: 10,
        height: 10,
        profile: 'adobe-rgb',
        workingProfile: 'srgb',
        knownFonts: KNOWN_FONTS,
        layers: [
          { id: 'a', name: 'Linked', placedLinked: true, alphaCoverage: 1 },
          { id: 'b', name: 'Title', fontFamily: 'Definitely Not Installed', alphaCoverage: 0.5 },
        ],
      });
      const ids = findings.map((f) => f.id);
      return ids.includes('missing-linked-file') &&
        ids.includes('missing-font') &&
        ids.includes('profile-mismatch')
        ? ok(`findings: ${ids.join(', ')}`)
        : bad(`findings: ${ids.join(', ')}`);
    }
    case 'disk-full-save':
    case 'disk-full-filter': {
      const save = saveFailurePlan('disk-full');
      const scratch = saveFailurePlan('scratch-full');
      return save.documentKeptInMemory && save.lastGoodFilePreserved && scratch.choices.length >= 2
        ? ok(
            `save kept in memory + last good preserved; scratch choices: ${scratch.choices.join(' / ')}`,
          )
        : bad('plan incomplete');
    }
    case 'gpu-job-failure': {
      const first = jobRetryPlan(0);
      const exhausted = jobRetryPlan(3);
      return first.retry && first.delayMs === 500 && !exhausted.retry
        ? ok(`retry backoff 500ms→; exhausted after 3 with CPU fallback stated`)
        : bad(JSON.stringify({ first, exhausted }));
    }
    case 'network-drop': {
      const plan = offlineQueuePlan(
        [
          { id: '1', label: 'Brush stroke', baseRevision: 5 },
          { id: '2', label: 'Filter', baseRevision: 3 },
        ],
        5,
      );
      return plan.replayInOrder.length === 1 && plan.conflicts.length === 1
        ? ok(plan.message)
        : bad(plan.message);
    }
    case 'empty-document':
    case 'single-background': {
      const empty = documentHealth({ name: 'e', width: 8, height: 8, layers: [] });
      const bg = documentHealth({
        name: 'b',
        width: 8,
        height: 8,
        layers: [{ id: 'x', name: 'Background', alphaCoverage: 1 }],
      });
      return empty.some((f) => f.id === 'empty-document') &&
        bg.some((f) => f.id === 'single-background')
        ? ok('empty flagged as error; single background flagged with unlock choice')
        : bad('missing findings');
    }
    case 'locked-layer-edit': {
      const decision = guardEdit({ name: 'Artwork', locked: true });
      return !decision.allowed && decision.choices.includes('Unlock layer')
        ? ok(decision.message)
        : bad(decision.message);
    }
    case 'empty-selection-op': {
      const decision = guardSelection(null, 'Fill');
      return !decision.allowed && decision.choices[0] === 'Select all and retry'
        ? ok(decision.message)
        : bad(decision.message);
    }
    case 'filter-empty-layer': {
      const decision = guardFilterOnLayer({ name: 'Layer 1', alphaCoverage: 0 });
      return !decision.allowed && decision.choices.includes('Run anyway')
        ? ok(decision.message)
        : bad(decision.message);
    }
    case 'huge-brush': {
      const decision = guardBrush(100000, { width: 800, height: 600 });
      return !decision.allowed && decision.adjusted === 3200
        ? ok(decision.message)
        : bad(decision.message);
    }
    case 'one-pixel-document':
    case 'fully-transparent': {
      const doc = await createDocument('tiny', 1, 1, { background: 'transparent' });
      const report = await healthReport(doc);
      const ids = report.findings.map((f) => f.id);
      return ids.includes('one-pixel-document') && ids.includes('fully-transparent')
        ? ok(`1×1 transparent health findings: ${ids.join(', ')}`)
        : bad(`findings: ${ids.join(', ')}`);
    }
    case 'negative-32bit':
    case 'cmyk-400-ink': {
      const findings = documentHealth({
        name: 'probe',
        width: 4,
        height: 4,
        colorMode: 'cmyk',
        bitDepth: 32,
        maxTotalInkPercent: 400,
        negativeSamples: 17,
        layers: [{ id: 'a', name: 'Background', alphaCoverage: 1 }],
      });
      const ids = findings.map((f) => f.id);
      return ids.includes('cmyk-ink-over-limit') && ids.includes('negative-32bit')
        ? ok(findings.map((f) => f.message).join(' '))
        : bad(`findings: ${ids.join(', ')}`);
    }
    case 'undo-past-beginning':
    case 'redo-after-edit':
    case 'purge-then-history-brush': {
      const undo = historyEdge({ action: 'undo', undoDepth: 0, redoDepth: 2 });
      const edit = historyEdge({ action: 'new-edit', undoDepth: 1, redoDepth: 2 });
      const brush = historyEdge({
        action: 'history-brush',
        undoDepth: 0,
        redoDepth: 0,
        purged: true,
        hasSnapshot: true,
      });
      return !undo.allowed && edit.allowed && !brush.allowed
        ? ok(`${undo.message} ${edit.message} ${brush.message}`)
        : bad('history edge decision wrong');
    }
    case 'concurrent-edit-conflict': {
      const local = await createDocument('local', 8, 8);
      const remote = structuredClone(local);
      remote.layers[0]!.pngBase64 = Buffer.from('different').toString('base64');
      remote.layers.push({ ...remote.layers[1]!, id: 'remote-only', name: 'Remote layer' });
      const plan = conflictPlanForDocs(local, remote);
      return plan.hasConflict && plan.changed.length === 1 && plan.addedRemotely.length === 1
        ? ok(
            `changed=${plan.changed.join(',')} addedRemotely=${plan.addedRemotely.join(',')} choices=${plan.choices.map((c) => c.id).join('/')}`,
          )
        : bad(JSON.stringify(plan));
    }
    default:
      throw new Error(`Unknown edge case “${id}”`);
  }
}

export async function edgeProbe(id: string): Promise<EdgeProbeResult> {
  if (!EDGE_CASES.some((c) => c.id === id)) throw new Error(`Unknown edge case “${id}”`);
  return probe(id);
}

export async function verifyEdgeStates() {
  const results: EdgeProbeResult[] = [];
  for (const edgeCase of EDGE_CASES) results.push(await probe(edgeCase.id));
  return {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  };
}

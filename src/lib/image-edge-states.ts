/**
 * Image slice 24 (§39): error, empty & edge states — pure catalogue +
 * decision engines. Server salvage/health decoding lives in
 * src/server/image-edge-states.ts; everything here is deterministic
 * data/math shared by panel, server verification and MCP catalogue.
 * Every refusal carries plain language plus actionable choices — never
 * a silent no-op.
 */
import { detectFormat, formatByExtension } from './image-access-formats';

export type EdgeGroup =
  'open-recovery' | 'resources' | 'empty-locked' | 'extremes' | 'history' | 'collaboration';

export interface EdgeCase {
  id: string;
  group: EdgeGroup;
  label: string;
  /** What the user sees. */
  detail: string;
  /** Actionable choices offered, in order. */
  choices: string[];
  status: 'handled' | 'status';
  procedure?: string | undefined;
}

export const EDGE_CASES: EdgeCase[] = [
  {
    id: 'corrupt-psd',
    group: 'open-recovery',
    label: 'Corrupt / truncated PSD',
    detail:
      'Header is validated before decode; a truncated file with a readable header opens as a recovered copy (layers or composite salvage), a file with no salvageable pixels refuses plainly.',
    choices: ['Open recovered copy', 'Open flattened composite', 'Cancel'],
    status: 'handled',
    procedure: 'image.recoverOpen',
  },
  {
    id: 'unsupported-feature',
    group: 'open-recovery',
    label: 'Unsupported feature in file',
    detail:
      'Status-only formats and unsupported PSD features are named with the registry note; the document still opens flattened where pixels exist.',
    choices: ['Open flattened', 'See fidelity report', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeCatalogue',
  },
  {
    id: 'missing-linked-file',
    group: 'open-recovery',
    label: 'Missing linked file',
    detail:
      'A linked smart object whose source reference/hash is gone is flagged in the health report; embedded pixels keep rendering.',
    choices: ['Replace contents', 'Convert to embedded', 'Keep and ignore'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'missing-font',
    group: 'open-recovery',
    label: 'Missing font',
    detail:
      'Text layers naming fonts outside the known set are listed; the layer keeps its rendered pixels and the font name for when the font returns.',
    choices: ['Substitute font', 'Keep rendered pixels', 'Ignore'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'profile-mismatch',
    group: 'open-recovery',
    label: 'Profile mismatch on open',
    detail:
      'An embedded profile differing from the working profile asks instead of silently converting (assign / convert / discard).',
    choices: ['Convert to working profile', 'Assign embedded profile', 'Discard profile'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'disk-full-save',
    group: 'resources',
    label: 'Disk full / scratch full during save',
    detail:
      'The document stays in memory, the last good file is never overwritten by a partial write, and save-a-copy / free-space / retry are offered.',
    choices: ['Save a copy elsewhere', 'Free space and retry', 'Keep editing unsaved'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'disk-full-filter',
    group: 'resources',
    label: 'Scratch full during filter',
    detail:
      'A filter that cannot allocate its scratch buffers leaves the layer byte-identical and states the size it needed.',
    choices: ['Retry with smaller selection', 'Free space and retry', 'Cancel filter'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'gpu-job-failure',
    group: 'resources',
    label: 'Server GPU job failure with retry',
    detail:
      'Bounded exponential-backoff retries, then a plain failure naming the CPU fallback; the document is never half-updated.',
    choices: ['Retry job', 'Run on CPU', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'network-drop',
    group: 'resources',
    label: 'Network drop mid-edit, queued ops',
    detail:
      'Ops queue locally and replay in order on reconnect; conflicts surface for resolution, nothing is dropped silently.',
    choices: ['Reconnect and replay', 'Review queued ops', 'Discard queue'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'empty-document',
    group: 'empty-locked',
    label: 'Empty document (no layers)',
    detail:
      'Health report flags it; painting/filtering offers to add a layer instead of failing obscurely.',
    choices: ['Add a layer', 'Close document'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'single-background',
    group: 'empty-locked',
    label: 'Single background layer',
    detail:
      'Background restrictions (no transparency, no move) are stated with the unlock-to-layer choice.',
    choices: ['Unlock to layer', 'Add a layer above', 'Keep background'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'locked-layer-edit',
    group: 'empty-locked',
    label: 'Locked layer edit attempt',
    detail: 'Editing a locked layer refuses with the layer named and an unlock choice.',
    choices: ['Unlock layer', 'Duplicate layer and edit copy', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'empty-selection-op',
    group: 'empty-locked',
    label: 'Operation with empty selection',
    detail:
      'Fill/stroke/clear/copy with no selection offers Select All instead of silently doing nothing.',
    choices: ['Select all and retry', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'filter-empty-layer',
    group: 'empty-locked',
    label: 'Filter on empty layer',
    detail:
      'A fully transparent layer is named before the filter runs; running anyway is allowed where the filter generates pixels.',
    choices: ['Run anyway', 'Pick another layer', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'huge-brush',
    group: 'extremes',
    label: 'Extremely large brush',
    detail:
      'Brush size clamps to a stated maximum relative to the canvas so a stray 100000px brush cannot stall painting.',
    choices: ['Use clamped size', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'one-pixel-document',
    group: 'extremes',
    label: '1-px document',
    detail: '1×1 (and 1×N) documents open, paint, filter and export; health report notes the size.',
    choices: ['Continue', 'Resize canvas'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'fully-transparent',
    group: 'extremes',
    label: 'Fully transparent document',
    detail:
      'Every layer at zero alpha coverage is flagged so an apparently blank document explains itself.',
    choices: ['Add a background', 'Continue'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'negative-32bit',
    group: 'extremes',
    label: '32-bit negative values',
    detail:
      'Negative float samples are counted and reported; display clamps, data is preserved for export.',
    choices: ['Keep values', 'Clamp to zero'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'cmyk-400-ink',
    group: 'extremes',
    label: 'CMYK 400% total ink',
    detail:
      'Total ink coverage over the limit (default 300%) is flagged per document with the measured maximum.',
    choices: ['Reduce black generation', 'Keep and warn at print'],
    status: 'handled',
    procedure: 'image.documentHealth',
  },
  {
    id: 'undo-past-beginning',
    group: 'history',
    label: 'Undo past beginning',
    detail: 'Undo with an empty branch is a stated no-op naming the earliest state.',
    choices: ['Stay at earliest state'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'redo-after-edit',
    group: 'history',
    label: 'Redo after new edit',
    detail:
      'Linear history clears the redo branch on a new edit and says so; non-linear history keeps it.',
    choices: ['Continue with new edit', 'Enable non-linear history'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'purge-then-history-brush',
    group: 'history',
    label: 'History purge, then history brush',
    detail:
      'After purge the history brush refuses plainly and offers snapshots as the source instead.',
    choices: ['Use a snapshot source', 'Cancel'],
    status: 'handled',
    procedure: 'image.edgeProbe',
  },
  {
    id: 'concurrent-edit-conflict',
    group: 'collaboration',
    label: 'Concurrent edit conflict',
    detail:
      'A save against a newer revision surfaces keep-mine / take-theirs / keep-both / merge-layers with a layer diff and what each choice loses.',
    choices: ['Keep mine', 'Take theirs', 'Keep both as a copy', 'Merge layer by layer'],
    status: 'handled',
    procedure: 'image.conflictPlan',
  },
];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function searchEdgeCases(query: string): EdgeCase[] {
  const q = fold(query.trim());
  if (!q) return EDGE_CASES;
  return EDGE_CASES.filter((c) => fold(`${c.label} ${c.detail} ${c.id} ${c.group}`).includes(q));
}

export function edgeSummary() {
  const groups: Record<string, number> = {};
  for (const c of EDGE_CASES) groups[c.group] = (groups[c.group] ?? 0) + 1;
  return {
    cases: EDGE_CASES.length,
    handled: EDGE_CASES.filter((c) => c.status === 'handled').length,
    status: EDGE_CASES.filter((c) => c.status === 'status').length,
    groups,
  };
}

/* ---------------- open diagnosis ---------------- */

export interface PsdHeader {
  version: number;
  channels: number;
  height: number;
  width: number;
  depth: number;
  colorMode: number;
  /** Bytes the header + declared sections claim. */
  declaredBytes: number;
  truncated: boolean;
}

export interface OpenDiagnosis {
  format: string | null;
  verdict: 'open' | 'open-recovered' | 'refuse';
  message: string;
  choices: string[];
  psd?: PsdHeader | undefined;
}

const u16 = (b: Uint8Array, o: number) => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u32 = (b: Uint8Array, o: number) =>
  ((b[o] ?? 0) * 0x1000000 + ((b[o + 1] ?? 0) << 16) + ((b[o + 2] ?? 0) << 8) + (b[o + 3] ?? 0)) >>>
  0;

/** Parse + validate a PSD/PSB header and its declared section lengths. */
export function parsePsdHeader(bytes: Uint8Array): PsdHeader | { error: string } {
  if (bytes.length < 26)
    return { error: `File is ${bytes.length} bytes — too short for a PSD header (26).` };
  const signature = String.fromCharCode(...bytes.subarray(0, 4));
  if (signature !== '8BPS')
    return { error: `Bad PSD signature “${signature}” — not a Photoshop file.` };
  const version = u16(bytes, 4);
  if (version !== 1 && version !== 2) return { error: `Unsupported PSD version ${version}.` };
  const channels = u16(bytes, 12);
  const height = u32(bytes, 14);
  const width = u32(bytes, 18);
  const depth = u16(bytes, 22);
  const colorMode = u16(bytes, 24);
  if (channels < 1 || channels > 56) return { error: `Implausible channel count ${channels}.` };
  if (width < 1 || height < 1 || width > 300000 || height > 300000)
    return { error: `Implausible dimensions ${width}×${height}.` };
  if (![1, 8, 16, 32].includes(depth)) return { error: `Unsupported bit depth ${depth}.` };
  // Colour-mode data + image resources + layer/mask info lengths follow.
  let offset = 26;
  let declared = 26;
  for (let section = 0; section < 3; section++) {
    if (offset + 4 > bytes.length) {
      declared = Number.POSITIVE_INFINITY;
      break;
    }
    const length = u32(bytes, offset);
    declared = offset + 4 + length;
    offset = declared;
    if (declared > bytes.length) break;
  }
  // Composite image data: compression u16, then raw bytes or RLE row
  // byte-counts (channels × height u16s) + the counted data. ZIP
  // compression has no declared length, so sections fitting is enough.
  if (declared <= bytes.length) {
    if (offset + 2 > bytes.length) declared = Number.POSITIVE_INFINITY;
    else {
      const compression = u16(bytes, offset);
      if (compression === 0) declared = offset + 2 + width * height * channels * (depth / 8);
      else if (compression === 1) {
        const rows = channels * height;
        if (offset + 2 + rows * 2 > bytes.length) declared = Number.POSITIVE_INFINITY;
        else {
          let dataBytes = 0;
          for (let row = 0; row < rows; row++) dataBytes += u16(bytes, offset + 2 + row * 2);
          declared = offset + 2 + rows * 2 + dataBytes;
        }
      }
    }
  }
  return {
    version,
    channels,
    height,
    width,
    depth,
    colorMode,
    declaredBytes: declared,
    truncated: declared > bytes.length,
  };
}

/** Diagnose an open attempt from name + bytes; magic bytes win. */
export function diagnoseOpen(name: string, bytes: Uint8Array): OpenDiagnosis {
  if (!bytes.length)
    return {
      format: null,
      verdict: 'refuse',
      message: `“${name}” is empty (0 bytes) — nothing to open.`,
      choices: ['Choose another file', 'Cancel'],
    };
  const detected = detectFormat(bytes);
  const ext = name.split('.').pop() ?? '';
  const byName = formatByExtension(ext);
  const format = detected ?? byName?.id ?? null;
  if (!format)
    return {
      format: null,
      verdict: 'refuse',
      message: `“${name}” is not an image format Dockflow recognises (no known magic bytes or extension).`,
      choices: ['Choose another file', 'Cancel'],
    };
  const entry = formatByExtension(format) ?? byName;
  if (entry && (entry.read === 'unsupported' || entry.read === 'status-only'))
    return {
      format,
      verdict: 'refuse',
      message: `${entry.name} is ${entry.read}: ${entry.notes}`,
      choices: ['Convert the file first', 'Cancel'],
    };
  if (format === 'psd' || format === 'psb') {
    const header = parsePsdHeader(bytes);
    if ('error' in header)
      return {
        format,
        verdict: 'refuse',
        message: `“${name}” cannot open: ${header.error}`,
        choices: ['Choose another file', 'Cancel'],
      };
    if (header.truncated)
      return {
        format,
        verdict: 'open-recovered',
        message: `“${name}” is truncated: header declares ${header.width}×${header.height}, ${header.channels} channels, ${header.depth}-bit, but the file ends early. Salvage will open what pixels survive as a recovered copy; the original file is untouched.`,
        choices: ['Open recovered copy', 'Open flattened composite', 'Cancel'],
        psd: header,
      };
    return {
      format,
      verdict: 'open',
      message: `PSD ${header.width}×${header.height}, ${header.channels} channels, ${header.depth}-bit — opens normally.`,
      choices: ['Open'],
      psd: header,
    };
  }
  return {
    format,
    verdict: 'open',
    message: `${entry?.name ?? format} — opens normally.`,
    choices: ['Open'],
  };
}

/* ---------------- document health ---------------- */

export interface HealthLayer {
  id: string;
  name: string;
  kind?: string | undefined;
  locked?: boolean | undefined;
  visible?: boolean | undefined;
  /** 0..1 fraction of pixels with alpha > 0, when decoded. */
  alphaCoverage?: number | undefined;
  fontFamily?: string | undefined;
  placedLinked?: boolean | undefined;
  placedSourceRef?: string | undefined;
  placedSourceHash?: string | undefined;
}

export interface HealthInput {
  name: string;
  width: number;
  height: number;
  layers: HealthLayer[];
  colorMode?: string | undefined;
  bitDepth?: number | undefined;
  profile?: string | undefined;
  workingProfile?: string | undefined;
  knownFonts?: string[] | undefined;
  /** Maximum total ink percent measured (CMYK), when decoded. */
  maxTotalInkPercent?: number | undefined;
  inkLimitPercent?: number | undefined;
  /** Count of negative float samples (32-bit), when decoded. */
  negativeSamples?: number | undefined;
}

export interface HealthFinding {
  id: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  choices: string[];
  layerId?: string | undefined;
}

export function documentHealth(input: HealthInput): HealthFinding[] {
  const findings: HealthFinding[] = [];
  const add = (f: HealthFinding) => findings.push(f);
  if (!input.layers.length)
    add({
      id: 'empty-document',
      severity: 'error',
      message: `“${input.name}” has no layers — painting and filters have nothing to act on.`,
      choices: ['Add a layer', 'Close document'],
    });
  if (input.layers.length === 1 && /^background$/i.test(input.layers[0]!.name))
    add({
      id: 'single-background',
      severity: 'info',
      message:
        'Single Background layer: no transparency and no moving until it is unlocked to a regular layer.',
      choices: ['Unlock to layer', 'Add a layer above', 'Keep background'],
      layerId: input.layers[0]!.id,
    });
  if (input.width === 1 || input.height === 1)
    add({
      id: 'one-pixel-document',
      severity: 'info',
      message: `Document is ${input.width}×${input.height}px — filters and brushes operate on a single row/column of pixels.`,
      choices: ['Continue', 'Resize canvas'],
    });
  const coverages = input.layers.map((l) => l.alphaCoverage).filter((c): c is number => c != null);
  if (
    input.layers.length &&
    coverages.length === input.layers.length &&
    coverages.every((c) => c === 0)
  )
    add({
      id: 'fully-transparent',
      severity: 'warning',
      message: 'Every layer is fully transparent — the document renders blank.',
      choices: ['Add a background', 'Continue'],
    });
  for (const layer of input.layers) {
    if (layer.locked)
      add({
        id: 'locked-layer',
        severity: 'info',
        message: `Layer “${layer.name}” is locked; edits will refuse with an unlock choice.`,
        choices: ['Unlock layer', 'Keep locked'],
        layerId: layer.id,
      });
    if (layer.placedLinked && !layer.placedSourceRef && !layer.placedSourceHash)
      add({
        id: 'missing-linked-file',
        severity: 'warning',
        message: `Linked smart object “${layer.name}” has no source reference — its embedded pixels still render, but it cannot refresh.`,
        choices: ['Replace contents', 'Convert to embedded', 'Keep and ignore'],
        layerId: layer.id,
      });
    if (layer.fontFamily && input.knownFonts && !input.knownFonts.includes(layer.fontFamily))
      add({
        id: 'missing-font',
        severity: 'warning',
        message: `Text layer “${layer.name}” uses font “${layer.fontFamily}”, which is not in the known font set; rendered pixels are kept.`,
        choices: ['Substitute font', 'Keep rendered pixels', 'Ignore'],
        layerId: layer.id,
      });
  }
  if (input.profile && input.workingProfile && input.profile !== input.workingProfile)
    add({
      id: 'profile-mismatch',
      severity: 'warning',
      message: `Embedded profile ${input.profile} differs from the working profile ${input.workingProfile}.`,
      choices: ['Convert to working profile', 'Assign embedded profile', 'Discard profile'],
    });
  const inkLimit = input.inkLimitPercent ?? 300;
  if (input.maxTotalInkPercent != null && input.maxTotalInkPercent > inkLimit)
    add({
      id: 'cmyk-ink-over-limit',
      severity: 'warning',
      message: `Maximum total ink is ${Math.round(input.maxTotalInkPercent)}% (limit ${inkLimit}%) — rich blacks may plug on press.`,
      choices: ['Reduce black generation', 'Keep and warn at print'],
    });
  if (input.negativeSamples != null && input.negativeSamples > 0)
    add({
      id: 'negative-32bit',
      severity: 'info',
      message: `${input.negativeSamples} negative 32-bit samples: display clamps to black, values are preserved for export.`,
      choices: ['Keep values', 'Clamp to zero'],
    });
  return findings;
}

/* ---------------- guards ---------------- */

export interface GuardDecision {
  allowed: boolean;
  message: string;
  choices: string[];
  /** Clamped value when the guard adjusts instead of refusing. */
  adjusted?: number | undefined;
}

export function guardEdit(layer: {
  name: string;
  locked?: boolean | undefined;
  kind?: string | undefined;
  alphaCoverage?: number | undefined;
}): GuardDecision {
  if (layer.locked)
    return {
      allowed: false,
      message: `Layer “${layer.name}” is locked.`,
      choices: ['Unlock layer', 'Duplicate layer and edit copy', 'Cancel'],
    };
  if (/^background$/i.test(layer.name))
    return {
      allowed: true,
      message: 'Background layer: painting works, transparency and moving need unlock first.',
      choices: ['Continue', 'Unlock to layer'],
    };
  return { allowed: true, message: `Layer “${layer.name}” is editable.`, choices: ['Continue'] };
}

export function guardSelection(
  selection: { width: number; height: number } | null | undefined,
  op: string,
): GuardDecision {
  if (!selection || selection.width <= 0 || selection.height <= 0)
    return {
      allowed: false,
      message: `${op} needs a selection, and none is active — nothing was changed.`,
      choices: ['Select all and retry', 'Cancel'],
    };
  return {
    allowed: true,
    message: `${op} applies to the ${Math.round(selection.width)}×${Math.round(selection.height)} selection.`,
    choices: ['Continue'],
  };
}

export function guardFilterOnLayer(layer: {
  name: string;
  alphaCoverage?: number | undefined;
}): GuardDecision {
  if (layer.alphaCoverage === 0)
    return {
      allowed: false,
      message: `Layer “${layer.name}” is fully transparent — most filters would change nothing.`,
      choices: ['Run anyway', 'Pick another layer', 'Cancel'],
    };
  return { allowed: true, message: `Filter applies to “${layer.name}”.`, choices: ['Continue'] };
}

/** Brush clamp: at most 4× the larger canvas side, at least 1px. */
export function guardBrush(size: number, canvas: { width: number; height: number }): GuardDecision {
  const max = Math.max(1, 4 * Math.max(canvas.width, canvas.height));
  if (!Number.isFinite(size) || size < 1)
    return {
      allowed: false,
      message: `Brush size ${size} is not usable; minimum is 1px.`,
      choices: ['Use 1px', 'Cancel'],
      adjusted: 1,
    };
  if (size > max)
    return {
      allowed: false,
      message: `Brush size ${Math.round(size)}px exceeds the ${max}px maximum for a ${canvas.width}×${canvas.height} canvas.`,
      choices: ['Use clamped size', 'Cancel'],
      adjusted: max,
    };
  return { allowed: true, message: `Brush size ${Math.round(size)}px.`, choices: ['Continue'] };
}

/* ---------------- history edges ---------------- */

export function historyEdge(input: {
  action: 'undo' | 'redo' | 'new-edit' | 'history-brush';
  undoDepth: number;
  redoDepth: number;
  purged?: boolean | undefined;
  nonLinear?: boolean | undefined;
  hasSnapshot?: boolean | undefined;
}): GuardDecision {
  switch (input.action) {
    case 'undo':
      return input.undoDepth > 0
        ? { allowed: true, message: `Undo (${input.undoDepth} states back).`, choices: ['Undo'] }
        : {
            allowed: false,
            message: 'Nothing to undo — already at the earliest history state.',
            choices: ['Stay at earliest state'],
          };
    case 'redo':
      return input.redoDepth > 0
        ? { allowed: true, message: `Redo (${input.redoDepth} states forward).`, choices: ['Redo'] }
        : {
            allowed: false,
            message: 'Nothing to redo — the redo branch is empty.',
            choices: ['Stay at current state'],
          };
    case 'new-edit':
      if (input.redoDepth > 0 && !input.nonLinear)
        return {
          allowed: true,
          message: `New edit clears the ${input.redoDepth}-state redo branch (linear history).`,
          choices: ['Continue with new edit', 'Enable non-linear history'],
        };
      return { allowed: true, message: 'New edit recorded.', choices: ['Continue'] };
    case 'history-brush':
      if (input.purged || input.undoDepth === 0)
        return {
          allowed: false,
          message: input.hasSnapshot
            ? 'History was purged, so the history brush has no source state; a snapshot can serve as the source.'
            : 'History was purged and no snapshot exists, so the history brush has no source state.',
          choices: input.hasSnapshot ? ['Use a snapshot source', 'Cancel'] : ['Cancel'],
        };
      return {
        allowed: true,
        message: 'History brush paints from the chosen history state.',
        choices: ['Continue'],
      };
  }
}

/* ---------------- resource plans ---------------- */

export function saveFailurePlan(kind: 'disk-full' | 'scratch-full' | 'permission' | 'unknown') {
  const messages = {
    'disk-full':
      'Disk full during save: the document stays in memory and the last good file was not overwritten.',
    'scratch-full': 'Scratch space full: the operation was rolled back and the layer is unchanged.',
    permission: 'Save was refused by file permissions; the document stays in memory.',
    unknown: 'Save failed; the document stays in memory and nothing was overwritten.',
  } as const;
  return {
    kind,
    message: messages[kind],
    documentKeptInMemory: true,
    lastGoodFilePreserved: true,
    choices:
      kind === 'scratch-full'
        ? ['Retry with smaller selection', 'Free space and retry', 'Cancel']
        : ['Save a copy elsewhere', 'Free space and retry', 'Keep editing unsaved'],
  };
}

/** Bounded retry: 3 attempts, 0.5s/1s/2s backoff, then CPU fallback stated. */
export function jobRetryPlan(attempt: number) {
  const maxAttempts = 3;
  if (attempt < maxAttempts)
    return {
      retry: true,
      attempt,
      maxAttempts,
      delayMs: 500 * 2 ** attempt,
      message: `Server job failed; retry ${attempt + 1} of ${maxAttempts} after ${500 * 2 ** attempt}ms.`,
      choices: ['Retry job', 'Run on CPU', 'Cancel'],
    };
  return {
    retry: false,
    attempt,
    maxAttempts,
    delayMs: 0,
    message: `Server job failed ${maxAttempts} times; the document is unchanged. CPU fallback remains available.`,
    choices: ['Run on CPU', 'Cancel'],
  };
}

export interface QueuedOp {
  id: string;
  label: string;
  baseRevision: number;
}

export function offlineQueuePlan(ops: QueuedOp[], currentRevision: number) {
  const replay = ops.filter((op) => op.baseRevision >= currentRevision || currentRevision === 0);
  const conflicts = ops.filter(
    (op) => !(op.baseRevision >= currentRevision || currentRevision === 0),
  );
  return {
    queued: ops.length,
    replayInOrder: replay.map((op) => op.id),
    conflicts: conflicts.map((op) => ({
      id: op.id,
      label: op.label,
      message: `“${op.label}” was queued against revision ${op.baseRevision}, current is ${currentRevision}.`,
    })),
    message: ops.length
      ? `${ops.length} queued op${ops.length === 1 ? '' : 's'}: ${replay.length} replay in order, ${conflicts.length} need conflict resolution. Nothing is dropped silently.`
      : 'No queued ops.',
    choices: ['Reconnect and replay', 'Review queued ops', 'Discard queue'],
  };
}

/* ---------------- conflict resolution ---------------- */

export interface ConflictLayer {
  id: string;
  name: string;
  hash: string;
}

export function conflictPlan(local: ConflictLayer[], remote: ConflictLayer[]) {
  const localById = new Map(local.map((l) => [l.id, l]));
  const remoteById = new Map(remote.map((l) => [l.id, l]));
  const addedLocally = local.filter((l) => !remoteById.has(l.id)).map((l) => l.name);
  const addedRemotely = remote.filter((l) => !localById.has(l.id)).map((l) => l.name);
  const changed = local
    .filter((l) => remoteById.has(l.id) && remoteById.get(l.id)!.hash !== l.hash)
    .map((l) => l.name);
  const identical = local.filter(
    (l) => remoteById.has(l.id) && remoteById.get(l.id)!.hash === l.hash,
  ).length;
  return {
    addedLocally,
    addedRemotely,
    changed,
    identical,
    hasConflict: changed.length > 0 || addedLocally.length > 0 || addedRemotely.length > 0,
    choices: [
      {
        id: 'keep-mine',
        label: 'Keep mine',
        loses: addedRemotely.length
          ? `Remote-only layers (${addedRemotely.join(', ')}) and remote edits to ${changed.join(', ') || 'nothing'} are discarded.`
          : 'Remote edits are discarded.',
      },
      {
        id: 'take-theirs',
        label: 'Take theirs',
        loses: addedLocally.length
          ? `Local-only layers (${addedLocally.join(', ')}) and local edits to ${changed.join(', ') || 'nothing'} are discarded.`
          : 'Local edits are discarded.',
      },
      {
        id: 'keep-both',
        label: 'Keep both as a copy',
        loses: 'Nothing; the remote version opens as a separate document copy.',
      },
      {
        id: 'merge-layers',
        label: 'Merge layer by layer',
        loses:
          changed.length > 0
            ? `Layers changed on both sides (${changed.join(', ')}) need a per-layer pick; added layers from both sides are kept.`
            : 'Nothing; added layers from both sides are kept.',
      },
    ],
  };
}

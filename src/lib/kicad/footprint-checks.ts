/**
 * Footprint checker + IPC-7351 naming + pin/pad mapping (slice 13,
 * .agents/notes/plans/kicad-editor.md §4). Re-exported from footprint-editor.
 */

import { footprintBounds } from './footprint-bounds';
import type { EditableFootprint, EditorPad } from './footprint-editor';

/* ------------------------------------------------------------------ */
/* Checker + IPC-7351 naming + pin/pad mapping                         */
/* ------------------------------------------------------------------ */

export interface FootprintIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
}

const padBox = (pad: EditorPad) => ({
  minX: pad.x - pad.width / 2,
  minY: pad.y - pad.height / 2,
  maxX: pad.x + pad.width / 2,
  maxY: pad.y + pad.height / 2,
});

export function checkFootprint(footprint: EditableFootprint): FootprintIssue[] {
  const issues: FootprintIssue[] = [];
  const error = (rule: string, message: string) =>
    issues.push({ severity: 'error', rule, message });
  const warn = (rule: string, message: string) =>
    issues.push({ severity: 'warning', rule, message });

  if (footprint.pads.length === 0) error('pads', 'Footprint has no pads');
  if (!footprint.description) warn('description', 'Missing description (KLC F5.2)');
  if (!footprint.keywords) warn('keywords', 'Missing keywords (KLC F5.2)');
  if (footprint.models.length === 0) warn('model', 'No 3D model assigned');
  if (!footprint.graphics.some((g) => g.kind === 'fp_text' && g.textKind === 'reference')) {
    error('reference', 'Missing reference text (REF**)');
  }
  if (!footprint.graphics.some((g) => g.kind === 'fp_text' && g.textKind === 'value')) {
    warn('value', 'Missing value text');
  }

  const numbers = new Map<string, number>();
  for (const pad of footprint.pads) {
    if (pad.number) numbers.set(pad.number, (numbers.get(pad.number) ?? 0) + 1);
  }
  for (const [number, count] of numbers) {
    // Repeated numbers are legitimate for exposed-pad thermal vias only.
    const repeated = footprint.pads.filter((pad) => pad.number === number);
    const thermalOnly = repeated.every(
      (pad) => pad.type === 'thru_hole' || pad.zoneConnection === 'solid',
    );
    if (count > 1 && !thermalOnly) {
      error('pad-numbering', `Pad number ${number} used ${count} times`);
    }
  }
  if (footprint.pads.length > 1 && !numbers.has('1') && !numbers.has('A1')) {
    warn('pin1', 'No pad 1 (or A1) — pin-1 identification missing');
  }

  for (const pad of footprint.pads) {
    if (pad.width <= 0 || pad.height <= 0) {
      error('pad-size', `Pad ${pad.number || '(unnumbered)'} has non-positive size`);
    }
    const drill = pad.drillOval ? Math.max(...pad.drillOval) : pad.drill;
    if (pad.type === 'thru_hole' || pad.type === 'np_thru_hole') {
      if (!drill) error('drill', `Through-hole pad ${pad.number} has no drill`);
      else if (drill >= Math.min(pad.width, pad.height)) {
        error('drill', `Pad ${pad.number} drill ${drill}mm >= pad size`);
      } else if (pad.type === 'thru_hole' && (Math.min(pad.width, pad.height) - drill) / 2 < 0.15) {
        warn('annular', `Pad ${pad.number} annular ring below 0.15mm`);
      }
    }
    if (pad.type === 'smd' && !pad.layers.some((layer) => layer.endsWith('.Mask'))) {
      warn('mask', `SMD pad ${pad.number} has no solder-mask layer`);
    }
    if (pad.shape === 'custom' && !pad.customPrimitives?.length) {
      error('custom-shape', `Custom pad ${pad.number} has no graphic primitives`);
    }
  }

  // Overlapping pads (different numbers).
  for (let i = 0; i < footprint.pads.length; i++) {
    for (let j = i + 1; j < footprint.pads.length; j++) {
      const a = footprint.pads[i] as EditorPad;
      const b = footprint.pads[j] as EditorPad;
      if (a.number === b.number) continue;
      const boxA = padBox(a);
      const boxB = padBox(b);
      if (
        boxA.minX < boxB.maxX &&
        boxB.minX < boxA.maxX &&
        boxA.minY < boxB.maxY &&
        boxB.minY < boxA.maxY
      ) {
        error('pad-overlap', `Pads ${a.number} and ${b.number} overlap`);
      }
    }
  }

  const courtyard = footprint.graphics.find((g) => g.layer.endsWith('.CrtYd'));
  if (!courtyard) {
    error('courtyard', 'Missing courtyard (KLC F6.3)');
  } else {
    const bounds = footprintBounds({
      ...footprint,
      graphics: footprint.graphics.filter(
        (g) => !g.layer.endsWith('.CrtYd') && g.kind !== 'fp_text',
      ),
    });
    const minX = Math.min(courtyard.start[0], courtyard.end[0]);
    const maxX = Math.max(courtyard.start[0], courtyard.end[0]);
    const minY = Math.min(courtyard.start[1], courtyard.end[1]);
    const maxY = Math.max(courtyard.start[1], courtyard.end[1]);
    if (minX > bounds.minX || maxX < bounds.maxX || minY > bounds.minY || maxY < bounds.maxY) {
      error('courtyard', 'Courtyard does not enclose pads and body');
    }
  }

  // Silk over pads: silk line/rect/circle geometry intersecting a pad box.
  for (const graphic of footprint.graphics) {
    if (!graphic.layer.endsWith('.SilkS') || graphic.kind === 'fp_text') continue;
    const points =
      graphic.kind === 'fp_poly'
        ? (graphic.points ?? [])
        : graphic.kind === 'fp_circle'
          ? [graphic.start]
          : [graphic.start, graphic.end];
    const silkBox = {
      minX: Math.min(...points.map((p) => p[0])),
      maxX: Math.max(...points.map((p) => p[0])),
      minY: Math.min(...points.map((p) => p[1])),
      maxY: Math.max(...points.map((p) => p[1])),
    };
    // Rect outlines are hollow: only their edges count.
    const edges =
      graphic.kind === 'fp_rect'
        ? [
            { ...silkBox, maxY: silkBox.minY },
            { ...silkBox, minY: silkBox.maxY },
            { ...silkBox, maxX: silkBox.minX },
            { ...silkBox, minX: silkBox.maxX },
          ]
        : [silkBox];
    for (const pad of footprint.pads) {
      const box = padBox(pad);
      const hit = edges.some(
        (edge) =>
          edge.minX < box.maxX &&
          box.minX < edge.maxX &&
          edge.minY < box.maxY &&
          box.minY < edge.maxY,
      );
      if (hit) {
        warn('silk-over-pad', `Silkscreen ${graphic.kind} overlaps pad ${pad.number}`);
        break;
      }
    }
  }
  return issues;
}

export interface Ipc7351Options {
  family: string; // e.g. QFN, SOIC, R, C, BGA
  pinCount: number;
  bodyWidth: number;
  bodyLength: number;
  height?: number | undefined;
  pitch?: number | undefined;
  exposedPad?: number | undefined;
  density?: 'L' | 'N' | 'M' | undefined;
}

/** IPC-7351-style name: FAMILY-PINS_WxLxH-PITCH-EP-DENSITY (mm, 2dp x100). */
export function ipc7351Name(options: Ipc7351Options): string {
  const dim = (value: number) => String(Math.round(value * 100)).padStart(4, '0');
  const parts = [
    `${options.family.toUpperCase()}-${options.pinCount}`,
    `${dim(options.bodyWidth)}X${dim(options.bodyLength)}${options.height ? `X${dim(options.height)}` : ''}`,
  ];
  if (options.pitch) parts.push(`P${dim(options.pitch)}`);
  if (options.exposedPad) parts.push(`EP${dim(options.exposedPad)}X${dim(options.exposedPad)}`);
  parts.push(options.density ?? 'N');
  return parts.join('-');
}

export interface PinPadMapping {
  matched: string[];
  pinsWithoutPads: string[];
  padsWithoutPins: string[];
  ok: boolean;
}

export function pinPadMapping(pinNumbers: string[], footprint: EditableFootprint): PinPadMapping {
  const pins = new Set(pinNumbers.map((number) => number.toUpperCase()));
  const pads = new Set(footprint.pads.map((pad) => pad.number.toUpperCase()).filter(Boolean));
  const matched = [...pins].filter((number) => pads.has(number)).sort();
  const pinsWithoutPads = [...pins].filter((number) => !pads.has(number)).sort();
  // Exposed-pad / mechanical pads legitimately have no symbol pin.
  const padsWithoutPins = [...pads]
    .filter((number) => !pins.has(number) && number !== 'EP' && number !== 'MP')
    .sort();
  return {
    matched,
    pinsWithoutPads,
    padsWithoutPins,
    ok: pinsWithoutPads.length === 0 && padsWithoutPins.length === 0,
  };
}

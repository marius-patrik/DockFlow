/**
 * Expanded DRC (slice 9): net-class-aware clearance/shorting, global
 * constraint checks (track/via/hole/annular/hole-to-hole/copper-to-edge),
 * silk-over-copper, text size, diff-pair width/skew, severity config +
 * exclusions, text/JSON/HTML report. Pure over the board model + design
 * setup; exposed as `kicad.setup.drc` (auto-MCP).
 */

import {
  type Board,
  type DrcMarker,
  netName,
  padLayer,
  padPosition,
  pointSegmentDistance,
  runDrc,
} from './board';
import {
  type BoardDesignSetup,
  defaultBoardDesignSetup,
  diffPairs,
  effectiveClearanceMm,
  outlineBounds,
  resolveNetClass,
} from './board-setup';

export interface DrcOptions {
  severities?: Record<string, 'error' | 'warning' | 'ignore'> | undefined;
  exclusions?:
    | Array<{ rule: string; message?: string | undefined; comment?: string | undefined }>
    | undefined;
}

const segmentGap = (a: Board['tracks'][number], b: Board['tracks'][number]): number =>
  Math.min(
    pointSegmentDistance(a.start[0], a.start[1], b.start, b.end),
    pointSegmentDistance(a.end[0], a.end[1], b.start, b.end),
    pointSegmentDistance(b.start[0], b.start[1], a.start, a.end),
    pointSegmentDistance(b.end[0], b.end[1], a.start, a.end),
  ) -
  (a.width + b.width) / 2;

/**
 * Expanded DRC: base checks (unconnected, courtyard, outline, via drill)
 * plus net-class-aware clearance/shorting, global constraint checks
 * (track/via/hole/annular/hole-to-hole/copper-to-edge), silk-over-copper,
 * text size, and diff-pair width/gap/skew. Severity config and
 * exclusions apply per rule, mirroring ERC slice 5.
 */
export function runDrcFull(
  board: Board,
  setup: BoardDesignSetup = defaultBoardDesignSetup(),
  options: DrcOptions = {},
): DrcMarker[] {
  const c = setup.constraints;
  const markers: DrcMarker[] = runDrc(board).filter(
    (marker) => !['track_width', 'clearance', 'shorting', 'annular_ring'].includes(marker.rule),
  );
  const push = (marker: DrcMarker) => markers.push(marker);

  for (let i = 0; i < board.tracks.length; i++) {
    const a = board.tracks[i] as Board['tracks'][number];
    const nameA = netName(board, a.netId);
    if (a.width < c.minTrackWidth)
      push({
        severity: 'error',
        rule: 'track_width',
        net: nameA,
        x: a.start[0],
        y: a.start[1],
        message: `Track width ${a.width}mm below ${c.minTrackWidth}mm minimum (${nameA})`,
      });
    for (let j = i + 1; j < board.tracks.length; j++) {
      const b = board.tracks[j] as Board['tracks'][number];
      if (a.layer !== b.layer || a.netId === b.netId) continue;
      const required = effectiveClearanceMm(setup, nameA, netName(board, b.netId));
      const gap = segmentGap(a, b);
      if (gap < required)
        push({
          severity: 'error',
          rule: gap < 0 ? 'shorting' : 'clearance',
          net: nameA,
          x: a.start[0],
          y: a.start[1],
          message: `${gap < 0 ? 'Short' : `Clearance ${gap.toFixed(3)}mm < ${required}mm`} between ${nameA} and ${netName(board, b.netId)} on ${a.layer}`,
        });
    }
    for (const footprint of board.footprints) {
      for (const pad of footprint.pads) {
        if (!pad.netId || pad.netId === a.netId || padLayer(footprint, pad) !== a.layer) continue;
        const [x, y] = padPosition(footprint, pad);
        const required = effectiveClearanceMm(setup, nameA, netName(board, pad.netId));
        const gap =
          pointSegmentDistance(x, y, a.start, a.end) -
          a.width / 2 -
          Math.max(pad.width, pad.height) / 2;
        if (gap < required)
          push({
            severity: 'error',
            rule: gap < 0 ? 'shorting' : 'clearance',
            net: nameA,
            x,
            y,
            message: `${gap < 0 ? 'Short' : `Clearance ${gap.toFixed(3)}mm < ${required}mm`}: track ${nameA} to pad ${footprint.reference}.${pad.number} (${netName(board, pad.netId)})`,
          });
      }
    }
  }

  const holes: Array<{ x: number; y: number; drill: number; label: string }> = [];
  for (const via of board.vias) {
    holes.push({ x: via.x, y: via.y, drill: via.drill, label: `via ${netName(board, via.netId)}` });
    if (via.size < c.minViaDiameter)
      push({
        severity: 'error',
        rule: 'via_diameter',
        x: via.x,
        y: via.y,
        message: `Via diameter ${via.size}mm below ${c.minViaDiameter}mm minimum`,
      });
    if (via.drill < c.minViaDrill)
      push({
        severity: 'error',
        rule: 'via_drill_min',
        x: via.x,
        y: via.y,
        message: `Via drill ${via.drill}mm below ${c.minViaDrill}mm minimum`,
      });
    const ring = (via.size - via.drill) / 2;
    if (ring < c.minAnnularRing)
      push({
        severity: 'warning',
        rule: 'annular_ring',
        x: via.x,
        y: via.y,
        message: `Via annular ring ${ring.toFixed(3)}mm below ${c.minAnnularRing}mm`,
      });
  }
  for (const footprint of board.footprints)
    for (const pad of footprint.pads)
      if (pad.drill) {
        const [x, y] = padPosition(footprint, pad);
        holes.push({ x, y, drill: pad.drill, label: `pad ${footprint.reference}.${pad.number}` });
        const ring = (Math.min(pad.width, pad.height) - pad.drill) / 2;
        if (ring < c.minAnnularRing)
          push({
            severity: 'warning',
            rule: 'annular_ring',
            x,
            y,
            message: `Pad ${footprint.reference}.${pad.number} annular ring ${ring.toFixed(3)}mm below ${c.minAnnularRing}mm`,
          });
      }
  for (let i = 0; i < holes.length; i++)
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i] as (typeof holes)[number];
      const b = holes[j] as (typeof holes)[number];
      const edgeGap = Math.hypot(a.x - b.x, a.y - b.y) - (a.drill + b.drill) / 2;
      if (edgeGap < c.holeToHole)
        push({
          severity: 'error',
          rule: 'hole_to_hole',
          x: a.x,
          y: a.y,
          message: `Hole-to-hole ${edgeGap.toFixed(3)}mm < ${c.holeToHole}mm between ${a.label} and ${b.label}`,
        });
    }

  const bounds = outlineBounds(board);
  if (bounds) {
    const edgeDistance = (x: number, y: number) =>
      Math.min(x - bounds[0], bounds[2] - x, y - bounds[1], bounds[3] - y);
    for (const track of board.tracks)
      for (const [x, y] of [track.start, track.end])
        if (edgeDistance(x, y) - track.width / 2 < c.copperToEdge)
          push({
            severity: 'error',
            rule: 'copper_to_edge',
            net: netName(board, track.netId),
            x,
            y,
            message: `Track ${netName(board, track.netId)} copper-to-edge below ${c.copperToEdge}mm`,
          });
    for (const via of board.vias)
      if (edgeDistance(via.x, via.y) - via.size / 2 < c.copperToEdge)
        push({
          severity: 'error',
          rule: 'copper_to_edge',
          x: via.x,
          y: via.y,
          message: `Via copper-to-edge below ${c.copperToEdge}mm`,
        });
  }

  for (const graphic of board.graphics) {
    if (graphic.kind === 'text' && graphic.width < c.minTextThickness)
      push({
        severity: 'warning',
        rule: 'text_thickness',
        x: graphic.start[0],
        y: graphic.start[1],
        message: `Text thickness ${graphic.width}mm below ${c.minTextThickness}mm minimum`,
      });
    if (!graphic.layer.endsWith('.SilkS')) continue;
    const silkSide = graphic.layer.startsWith('F.') ? 'F.Cu' : 'B.Cu';
    for (const footprint of board.footprints)
      for (const pad of footprint.pads) {
        if (padLayer(footprint, pad) !== silkSide) continue;
        const [x, y] = padPosition(footprint, pad);
        const gap =
          pointSegmentDistance(x, y, graphic.start, graphic.end) -
          Math.max(pad.width, pad.height) / 2;
        if (gap < c.silkClearance)
          push({
            severity: 'warning',
            rule: 'silk_over_copper',
            x,
            y,
            message: `Silkscreen within ${c.silkClearance}mm of pad ${footprint.reference}.${pad.number}`,
          });
      }
  }

  for (const pair of diffPairs(board)) {
    const netClass = resolveNetClass(setup, pair.positive);
    if (pair.skewMm > c.maxDiffPairSkewMm)
      push({
        severity: 'warning',
        rule: 'diff_pair_skew',
        net: pair.positive,
        message: `Diff pair ${pair.base} skew ${pair.skewMm.toFixed(3)}mm > ${c.maxDiffPairSkewMm}mm (${pair.positive} ${pair.positiveLengthMm.toFixed(2)}mm vs ${pair.negative} ${pair.negativeLengthMm.toFixed(2)}mm)`,
      });
    for (const track of board.tracks) {
      const name = netName(board, track.netId);
      if (
        (name === pair.positive || name === pair.negative) &&
        Math.abs(track.width - netClass.diffPairWidth) > 0.001
      )
        push({
          severity: 'warning',
          rule: 'diff_pair_width',
          net: name,
          x: track.start[0],
          y: track.start[1],
          message: `Diff pair ${pair.base} track width ${track.width}mm != class ${netClass.name} ${netClass.diffPairWidth}mm (${name})`,
        });
    }
  }

  const excluded = (marker: DrcMarker) =>
    (options.exclusions ?? []).some(
      (exclusion) =>
        exclusion.rule === marker.rule &&
        (exclusion.message === undefined || marker.message.includes(exclusion.message)),
    );
  return markers
    .filter((marker) => !excluded(marker))
    .flatMap((marker) => {
      const severity = options.severities?.[marker.rule];
      if (severity === 'ignore') return [];
      return [{ ...marker, severity: severity ?? marker.severity }];
    });
}

export function drcReport(markers: DrcMarker[], format: 'text' | 'json' | 'html'): string {
  if (format === 'json') return JSON.stringify({ markers }, null, 2);
  if (format === 'html') {
    const rows = markers
      .map(
        (marker) =>
          `<tr><td>${marker.severity}</td><td>${marker.rule}</td><td>${marker.message.replace(/</g, '&lt;')}</td></tr>`,
      )
      .join('');
    return `<!doctype html><title>DRC report</title><h1>DRC: ${markers.length} marker(s)</h1><table>${rows}</table>`;
  }
  if (markers.length === 0) return 'DRC clean: no markers.';
  return markers
    .map(
      (marker) =>
        `[${marker.severity}] ${marker.rule}${marker.x !== undefined ? ` @ ${marker.x},${marker.y}` : ''}: ${marker.message}`,
    )
    .join('\n');
}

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
import {
  customClearanceMm,
  emptyRuleItem,
  parseCustomRules,
  type RuleItem,
  resolveCustomConstraints,
  uncoupledLengthMm,
} from './custom-rules';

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
  const customRules = setup.customRules ? parseCustomRules(setup.customRules) : null;
  const rules = customRules?.rules ?? [];
  for (const error of customRules?.errors ?? [])
    push({
      severity: 'warning',
      rule: 'custom_rule_parse',
      message: `Custom rules line ${error.line}: ${error.message}`,
    });
  const itemFor = (patch: Partial<RuleItem>): RuleItem =>
    emptyRuleItem({
      netClass: patch.net ? resolveNetClass(setup, patch.net).name : 'Default',
      ...patch,
    });
  const trackItem = (track: Board['tracks'][number]) =>
    itemFor({
      type: 'track',
      net: netName(board, track.netId),
      layer: track.layer,
      widthMm: track.width,
      x: track.start[0],
      y: track.start[1],
    });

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
    if (rules.length > 0) {
      const widthRule = resolveCustomConstraints(rules, trackItem(a), undefined, board).constraints
        .track_width;
      if (widthRule?.min !== undefined && a.width < widthRule.min)
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: nameA,
          x: a.start[0],
          y: a.start[1],
          message: `Custom rule "${widthRule.rule}": track width ${a.width}mm below ${widthRule.min}mm (${nameA})`,
        });
      if (widthRule?.max !== undefined && a.width > widthRule.max)
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: nameA,
          x: a.start[0],
          y: a.start[1],
          message: `Custom rule "${widthRule.rule}": track width ${a.width}mm above ${widthRule.max}mm (${nameA})`,
        });
    }
    for (let j = i + 1; j < board.tracks.length; j++) {
      const b = board.tracks[j] as Board['tracks'][number];
      if (a.layer !== b.layer || a.netId === b.netId) continue;
      const floor = effectiveClearanceMm(setup, nameA, netName(board, b.netId));
      const custom =
        rules.length > 0
          ? customClearanceMm(rules, trackItem(a), trackItem(b), floor, board)
          : { clearanceMm: floor, creepageMm: floor, rule: null };
      const required = custom.creepageMm;
      const gap = segmentGap(a, b);
      if (gap < required)
        push({
          severity: 'error',
          rule: gap < 0 ? 'shorting' : 'clearance',
          net: nameA,
          x: a.start[0],
          y: a.start[1],
          message: `${gap < 0 ? 'Short' : `Clearance ${gap.toFixed(3)}mm < ${required}mm`} between ${nameA} and ${netName(board, b.netId)} on ${a.layer}${custom.rule && required > floor ? ` (custom rule "${custom.rule}"${custom.creepageMm > custom.clearanceMm ? ', creepage as surface gap' : ''})` : ''}`,
        });
    }
    for (const footprint of board.footprints) {
      for (const pad of footprint.pads) {
        if (!pad.netId || pad.netId === a.netId || padLayer(footprint, pad) !== a.layer) continue;
        const [x, y] = padPosition(footprint, pad);
        const floor = effectiveClearanceMm(setup, nameA, netName(board, pad.netId));
        const required =
          rules.length > 0
            ? customClearanceMm(
                rules,
                trackItem(a),
                itemFor({
                  type: pad.drill ? 'hole' : 'pad',
                  net: netName(board, pad.netId),
                  layer: a.layer,
                  reference: footprint.reference,
                  holeMm: pad.drill ?? 0,
                  x,
                  y,
                }),
                floor,
                board,
              ).creepageMm
            : floor;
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

  if (rules.length > 0) {
    const bounds2 = outlineBounds(board);
    const edgeDist = (x: number, y: number) =>
      bounds2 ? Math.min(x - bounds2[0], bounds2[2] - x, y - bounds2[1], bounds2[3] - y) : null;
    for (const via of board.vias) {
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'via',
          net: netName(board, via.netId),
          layer: via.layers[0],
          holeMm: via.drill,
          diameterMm: via.size,
          x: via.x,
          y: via.y,
        }),
        undefined,
        board,
      ).constraints;
      const dia = resolved.via_diameter;
      if (
        (dia?.min !== undefined && via.size < dia.min) ||
        (dia?.max !== undefined && via.size > dia.max)
      )
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: via.x,
          y: via.y,
          message: `Custom rule "${dia.rule}": via diameter ${via.size}mm outside ${dia.min ?? 0}–${dia.max ?? '∞'}mm`,
        });
      const hole = resolved.hole_size;
      if (
        (hole?.min !== undefined && via.drill < hole.min) ||
        (hole?.max !== undefined && via.drill > hole.max)
      )
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: via.x,
          y: via.y,
          message: `Custom rule "${hole.rule}": via hole ${via.drill}mm outside ${hole.min ?? 0}–${hole.max ?? '∞'}mm`,
        });
      const viaHole = resolved.via_hole;
      if (
        (viaHole?.min !== undefined && via.drill < viaHole.min) ||
        (viaHole?.max !== undefined && via.drill > viaHole.max)
      )
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: via.x,
          y: via.y,
          message: `Custom rule "${viaHole.rule}": via drill ${via.drill}mm outside ${viaHole.min ?? 0}–${viaHole.max ?? '∞'}mm (via_hole, ${netName(board, via.netId)})`,
        });
      const edge = resolved.edge_clearance;
      const dist = edgeDist(via.x, via.y);
      if (edge?.min !== undefined && dist !== null && dist - via.size / 2 < edge.min)
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: via.x,
          y: via.y,
          message: `Custom rule "${edge.rule}": via edge clearance below ${edge.min}mm`,
        });
    }
    for (const footprint of board.footprints)
      for (const pad of footprint.pads) {
        if (!pad.drill) continue;
        const [x, y] = padPosition(footprint, pad);
        const hole = resolveCustomConstraints(
          rules,
          itemFor({
            type: 'hole',
            net: netName(board, pad.netId),
            layer: padLayer(footprint, pad),
            reference: footprint.reference,
            holeMm: pad.drill,
            x,
            y,
          }),
          undefined,
          board,
        ).constraints.hole_size;
        if (
          (hole?.min !== undefined && pad.drill < hole.min) ||
          (hole?.max !== undefined && pad.drill > hole.max)
        )
          push({
            severity: 'error',
            rule: 'custom_rule',
            x,
            y,
            message: `Custom rule "${hole.rule}": pad ${footprint.reference}.${pad.number} hole ${pad.drill}mm outside ${hole.min ?? 0}–${hole.max ?? '∞'}mm`,
          });
      }
    for (const track of board.tracks) {
      const edge = resolveCustomConstraints(rules, trackItem(track), undefined, board).constraints
        .edge_clearance;
      if (edge?.min === undefined) continue;
      for (const [x, y] of [track.start, track.end]) {
        const dist = edgeDist(x, y);
        if (dist !== null && dist - track.width / 2 < edge.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            net: netName(board, track.netId),
            x,
            y,
            message: `Custom rule "${edge.rule}": track ${netName(board, track.netId)} edge clearance below ${edge.min}mm`,
          });
      }
    }

    // Hole clearance: drill edge to foreign track copper.
    for (const via of board.vias) {
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'hole',
          net: netName(board, via.netId),
          layer: via.layers[0],
          holeMm: via.drill,
          diameterMm: via.size,
          x: via.x,
          y: via.y,
        }),
        undefined,
        board,
      ).constraints.hole_clearance;
      if (resolved?.min === undefined) continue;
      for (const track of board.tracks) {
        if (track.netId === via.netId) continue;
        const gap =
          pointSegmentDistance(via.x, via.y, track.start, track.end) -
          via.drill / 2 -
          track.width / 2;
        if (gap < resolved.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            x: via.x,
            y: via.y,
            message: `Custom rule "${resolved.rule}": hole clearance ${gap.toFixed(3)}mm < ${resolved.min}mm to track ${netName(board, track.netId)}`,
          });
      }
    }
    // Courtyard clearance between footprint courtyard boxes.
    for (let i = 0; i < board.footprints.length; i++)
      for (let j = i + 1; j < board.footprints.length; j++) {
        const a = board.footprints[i] as Board['footprints'][number];
        const b = board.footprints[j] as Board['footprints'][number];
        const resolved = resolveCustomConstraints(
          rules,
          itemFor({
            type: 'footprint',
            layer: a.layer,
            reference: a.reference,
            value: a.value,
            x: a.x,
            y: a.y,
          }),
          itemFor({
            type: 'footprint',
            layer: b.layer,
            reference: b.reference,
            value: b.value,
            x: b.x,
            y: b.y,
          }),
          board,
        ).constraints.courtyard_clearance;
        if (resolved?.min === undefined) continue;
        const dx = Math.abs(a.x - b.x) - (a.courtyardWidth + b.courtyardWidth) / 2;
        const dy = Math.abs(a.y - b.y) - (a.courtyardHeight + b.courtyardHeight) / 2;
        const gap =
          dx > 0 || dy > 0 ? Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) : Math.max(dx, dy);
        if (gap < resolved.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            x: a.x,
            y: a.y,
            message: `Custom rule "${resolved.rule}": courtyard gap ${gap.toFixed(3)}mm < ${resolved.min}mm between ${a.reference} and ${b.reference}`,
          });
      }
    // Silk clearance, length/skew, via count, diff-pair gap, zone connection.
    for (const graphic of board.graphics) {
      if (!graphic.layer.endsWith('.SilkS')) continue;
      const silk = resolveCustomConstraints(
        rules,
        itemFor({
          type: graphic.kind === 'text' ? 'text' : 'graphic',
          layer: graphic.layer,
          widthMm: graphic.width,
          x: graphic.start[0],
          y: graphic.start[1],
        }),
        undefined,
        board,
      ).constraints.silk_clearance;
      if (silk?.min === undefined || silk.min <= c.silkClearance) continue;
      const silkSide = graphic.layer.startsWith('F.') ? 'F.Cu' : 'B.Cu';
      for (const footprint of board.footprints)
        for (const pad of footprint.pads) {
          if (padLayer(footprint, pad) !== silkSide) continue;
          const [x, y] = padPosition(footprint, pad);
          const gap =
            pointSegmentDistance(x, y, graphic.start, graphic.end) -
            Math.max(pad.width, pad.height) / 2;
          if (gap < silk.min)
            push({
              severity: 'warning',
              rule: 'custom_rule',
              x,
              y,
              message: `Custom rule "${silk.rule}": silkscreen within ${silk.min}mm of pad ${footprint.reference}.${pad.number}`,
            });
        }
    }
    for (const net of board.nets) {
      if (net.id === 0) continue;
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({ type: 'track', net: net.name, layer: 'F.Cu' }),
        undefined,
        board,
      ).constraints;
      const lengthMm = board.tracks
        .filter((t) => t.netId === net.id)
        .reduce((sum, t) => sum + Math.hypot(t.end[0] - t.start[0], t.end[1] - t.start[1]), 0);
      const length = resolved.length;
      if (
        (length?.min !== undefined && lengthMm < length.min) ||
        (length?.max !== undefined && lengthMm > length.max)
      )
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: net.name,
          message: `Custom rule "${length.rule}": net ${net.name} length ${lengthMm.toFixed(2)}mm outside ${length.min ?? 0}–${length.max ?? '∞'}mm`,
        });
      const count = resolved.via_count;
      const vias = board.vias.filter((via) => via.netId === net.id).length;
      if (count?.max !== undefined && vias > count.max)
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: net.name,
          message: `Custom rule "${count.rule}": net ${net.name} has ${vias} vias, max ${count.max}`,
        });
    }
    for (const pair of diffPairs(board)) {
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({ type: 'track', net: pair.positive, layer: 'F.Cu' }),
        itemFor({ type: 'track', net: pair.negative, layer: 'F.Cu' }),
        board,
      ).constraints;
      if (resolved.skew?.max !== undefined && pair.skewMm > resolved.skew.max)
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: pair.positive,
          message: `Custom rule "${resolved.skew.rule}": diff pair ${pair.base} skew ${pair.skewMm.toFixed(3)}mm > ${resolved.skew.max}mm`,
        });
      if (resolved.diff_pair_gap?.min !== undefined) {
        const pos = board.tracks.filter((t) => netName(board, t.netId) === pair.positive);
        const neg = board.tracks.filter((t) => netName(board, t.netId) === pair.negative);
        let minGap = Number.POSITIVE_INFINITY;
        for (const a of pos)
          for (const b of neg) if (a.layer === b.layer) minGap = Math.min(minGap, segmentGap(a, b));
        if (Number.isFinite(minGap) && minGap < resolved.diff_pair_gap.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            net: pair.positive,
            message: `Custom rule "${resolved.diff_pair_gap.rule}": diff pair ${pair.base} gap ${minGap.toFixed(3)}mm < ${resolved.diff_pair_gap.min}mm`,
          });
      }
      if (resolved.diff_pair_uncoupled?.max !== undefined) {
        const pos = board.tracks.filter((t) => netName(board, t.netId) === pair.positive);
        const neg = board.tracks.filter((t) => netName(board, t.netId) === pair.negative);
        const coupledGapMm =
          resolved.diff_pair_gap?.opt ??
          resolved.diff_pair_gap?.min ??
          resolveNetClass(setup, pair.positive).diffPairGap;
        const sides = [
          { net: pair.positive, uncoupledMm: uncoupledLengthMm(pos, neg, coupledGapMm) },
          { net: pair.negative, uncoupledMm: uncoupledLengthMm(neg, pos, coupledGapMm) },
        ];
        for (const side of sides)
          if (side.uncoupledMm > resolved.diff_pair_uncoupled.max)
            push({
              severity: 'error',
              rule: 'custom_rule',
              net: side.net,
              message: `Custom rule "${resolved.diff_pair_uncoupled.rule}": diff pair ${pair.base} uncoupled length ${side.uncoupledMm.toFixed(2)}mm > ${resolved.diff_pair_uncoupled.max}mm on ${side.net} (segment-granular, coupled within ${coupledGapMm}mm gap)`,
            });
      }
    }
    for (const zone of board.zones) {
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'zone',
          net: netName(board, zone.netId),
          layer: zone.layer,
          x: zone.polygon[0]?.[0] ?? 0,
          y: zone.polygon[0]?.[1] ?? 0,
        }),
        undefined,
        board,
      ).constraints.zone_connection;
      const actual = zone.padConnection ?? 'thermal';
      if (resolved?.value !== undefined && actual !== resolved.value)
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: netName(board, zone.netId),
          message: `Custom rule "${resolved.rule}": zone ${zone.name ?? netName(board, zone.netId)} connection ${actual}, required ${resolved.value}`,
        });
    }

    // Slice: annular width, hole-to-hole, physical clearance, text size,
    // zone thermal relief, and disallow constraints.
    const outside = (
      value: number,
      bound?: { min?: number | undefined; max?: number | undefined },
    ) =>
      bound !== undefined &&
      ((bound.min !== undefined && value < bound.min) ||
        (bound.max !== undefined && value > bound.max));
    for (const via of board.vias) {
      const annular = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'via',
          net: netName(board, via.netId),
          layer: via.layers[0],
          holeMm: via.drill,
          diameterMm: via.size,
          x: via.x,
          y: via.y,
        }),
        undefined,
        board,
      ).constraints.annular_width;
      const ring = (via.size - via.drill) / 2;
      if (outside(ring, annular))
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: via.x,
          y: via.y,
          message: `Custom rule "${annular?.rule}": via annular width ${ring.toFixed(3)}mm outside ${annular?.min ?? 0}–${annular?.max ?? '∞'}mm`,
        });
    }
    const ruleHoles: Array<{ item: RuleItem; label: string; drill: number }> = [];
    for (const via of board.vias)
      ruleHoles.push({
        drill: via.drill,
        label: `via ${netName(board, via.netId)}`,
        item: itemFor({
          type: 'hole',
          net: netName(board, via.netId),
          layer: via.layers[0],
          holeMm: via.drill,
          diameterMm: via.size,
          x: via.x,
          y: via.y,
        }),
      });
    for (const footprint of board.footprints)
      for (const pad of footprint.pads) {
        const [x, y] = padPosition(footprint, pad);
        const item = itemFor({
          type: pad.drill ? 'hole' : 'pad',
          net: netName(board, pad.netId),
          layer: padLayer(footprint, pad),
          reference: footprint.reference,
          value: footprint.value,
          holeMm: pad.drill ?? 0,
          diameterMm: Math.min(pad.width, pad.height),
          x,
          y,
        });
        if (pad.drill) {
          ruleHoles.push({
            drill: pad.drill,
            label: `pad ${footprint.reference}.${pad.number}`,
            item,
          });
          const annular = resolveCustomConstraints(rules, item, undefined, board).constraints
            .annular_width;
          const ring = (Math.min(pad.width, pad.height) - pad.drill) / 2;
          if (outside(ring, annular))
            push({
              severity: 'error',
              rule: 'custom_rule',
              x,
              y,
              message: `Custom rule "${annular?.rule}": pad ${footprint.reference}.${pad.number} annular width ${ring.toFixed(3)}mm outside ${annular?.min ?? 0}–${annular?.max ?? '∞'}mm`,
            });
        }
      }
    for (let i = 0; i < ruleHoles.length; i++)
      for (let j = i + 1; j < ruleHoles.length; j++) {
        const a = ruleHoles[i] as (typeof ruleHoles)[number];
        const b = ruleHoles[j] as (typeof ruleHoles)[number];
        const resolved = resolveCustomConstraints(rules, a.item, b.item, board).constraints
          .hole_to_hole;
        if (resolved?.min === undefined) continue;
        const gap = Math.hypot(a.item.x - b.item.x, a.item.y - b.item.y) - (a.drill + b.drill) / 2;
        if (gap < resolved.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            x: a.item.x,
            y: a.item.y,
            message: `Custom rule "${resolved.rule}": hole-to-hole ${gap.toFixed(3)}mm < ${resolved.min}mm between ${a.label} and ${b.label}`,
          });
      }
    for (let i = 0; i < board.tracks.length; i++)
      for (let j = i + 1; j < board.tracks.length; j++) {
        const a = board.tracks[i] as Board['tracks'][number];
        const b = board.tracks[j] as Board['tracks'][number];
        if (a.layer !== b.layer) continue;
        const resolved = resolveCustomConstraints(
          rules,
          trackItem(a),
          trackItem(b),
          board,
        ).constraints;
        const physical = resolved.physical_clearance;
        if (physical?.min === undefined) continue;
        const already = Math.max(
          a.netId === b.netId
            ? 0
            : effectiveClearanceMm(setup, netName(board, a.netId), netName(board, b.netId)),
          resolved.clearance?.min ?? 0,
          resolved.creepage?.min ?? 0,
        );
        const gap = segmentGap(a, b);
        if (gap < physical.min && physical.min > already)
          push({
            severity: 'error',
            rule: 'custom_rule',
            net: netName(board, a.netId),
            x: a.start[0],
            y: a.start[1],
            message: `Custom rule "${physical.rule}": physical clearance ${gap.toFixed(3)}mm < ${physical.min}mm between ${netName(board, a.netId)} and ${netName(board, b.netId)} on ${a.layer}`,
          });
      }
    for (const hole of ruleHoles) {
      const resolved = resolveCustomConstraints(rules, hole.item, undefined, board).constraints
        .physical_hole_clearance;
      if (resolved?.min === undefined) continue;
      for (const track of board.tracks) {
        const gap =
          pointSegmentDistance(hole.item.x, hole.item.y, track.start, track.end) -
          hole.drill / 2 -
          track.width / 2;
        if (gap < resolved.min)
          push({
            severity: 'error',
            rule: 'custom_rule',
            x: hole.item.x,
            y: hole.item.y,
            message: `Custom rule "${resolved.rule}": physical hole clearance ${gap.toFixed(3)}mm < ${resolved.min}mm from ${hole.label} to track ${netName(board, track.netId)}`,
          });
      }
    }
    for (const graphic of board.graphics) {
      if (graphic.kind !== 'text' && graphic.kind !== 'textbox') continue;
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'text',
          layer: graphic.layer,
          value: graphic.text ?? '',
          widthMm: graphic.thickness ?? graphic.width,
          x: graphic.start[0],
          y: graphic.start[1],
        }),
        undefined,
        board,
      ).constraints;
      if (graphic.fontSize !== undefined && outside(graphic.fontSize, resolved.text_height))
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: graphic.start[0],
          y: graphic.start[1],
          message: `Custom rule "${resolved.text_height?.rule}": text height ${graphic.fontSize}mm outside ${resolved.text_height?.min ?? 0}–${resolved.text_height?.max ?? '∞'}mm on ${graphic.layer}`,
        });
      const thickness = graphic.thickness ?? graphic.width;
      if (outside(thickness, resolved.text_thickness))
        push({
          severity: 'error',
          rule: 'custom_rule',
          x: graphic.start[0],
          y: graphic.start[1],
          message: `Custom rule "${resolved.text_thickness?.rule}": text thickness ${thickness}mm outside ${resolved.text_thickness?.min ?? 0}–${resolved.text_thickness?.max ?? '∞'}mm on ${graphic.layer}`,
        });
    }
    for (const zone of board.zones) {
      const resolved = resolveCustomConstraints(
        rules,
        itemFor({
          type: 'zone',
          net: netName(board, zone.netId),
          layer: zone.layer,
          x: zone.polygon[0]?.[0] ?? 0,
          y: zone.polygon[0]?.[1] ?? 0,
        }),
        undefined,
        board,
      ).constraints;
      const label = zone.name ?? netName(board, zone.netId);
      const gap = zone.thermalGap ?? 0.5;
      if (outside(gap, resolved.thermal_relief_gap))
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: netName(board, zone.netId),
          message: `Custom rule "${resolved.thermal_relief_gap?.rule}": zone ${label} thermal relief gap ${gap}mm outside ${resolved.thermal_relief_gap?.min ?? 0}–${resolved.thermal_relief_gap?.max ?? '∞'}mm`,
        });
      const spokeWidth = zone.thermalBridgeWidth ?? 0.5;
      if (outside(spokeWidth, resolved.thermal_spoke_width))
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: netName(board, zone.netId),
          message: `Custom rule "${resolved.thermal_spoke_width?.rule}": zone ${label} thermal spoke width ${spokeWidth}mm outside ${resolved.thermal_spoke_width?.min ?? 0}–${resolved.thermal_spoke_width?.max ?? '∞'}mm`,
        });
      const spokes = zone.thermalSpokes ?? 4;
      if (
        resolved.min_resolved_spokes?.min !== undefined &&
        spokes < resolved.min_resolved_spokes.min
      )
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: netName(board, zone.netId),
          message: `Custom rule "${resolved.min_resolved_spokes.rule}": zone ${label} has ${spokes} resolved spokes, minimum ${resolved.min_resolved_spokes.min}`,
        });
    }
    const disallowCheck = (item: RuleItem, kind: string, label: string) => {
      const resolved = resolveCustomConstraints(rules, item, undefined, board).constraints.disallow;
      if (resolved?.value && resolved.value.split(' ').includes(kind))
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: item.net || undefined,
          x: item.x,
          y: item.y,
          message: `Custom rule "${resolved.rule}": ${kind} disallowed here (${label})`,
        });
    };
    for (const track of board.tracks)
      disallowCheck(trackItem(track), 'track', `track ${netName(board, track.netId)}`);
    for (const via of board.vias) {
      const item = itemFor({
        type: 'via',
        net: netName(board, via.netId),
        layer: via.layers[0],
        holeMm: via.drill,
        diameterMm: via.size,
        x: via.x,
        y: via.y,
      });
      disallowCheck(item, 'via', `via ${netName(board, via.netId)}`);
      disallowCheck({ ...item, type: 'hole' }, 'hole', `via ${netName(board, via.netId)}`);
    }
    for (const footprint of board.footprints) {
      disallowCheck(
        itemFor({
          type: 'footprint',
          layer: footprint.layer,
          reference: footprint.reference,
          value: footprint.value,
          x: footprint.x,
          y: footprint.y,
        }),
        'footprint',
        `footprint ${footprint.reference}`,
      );
      for (const pad of footprint.pads) {
        const [x, y] = padPosition(footprint, pad);
        const item = itemFor({
          type: pad.drill ? 'hole' : 'pad',
          net: netName(board, pad.netId),
          layer: padLayer(footprint, pad),
          reference: footprint.reference,
          value: footprint.value,
          holeMm: pad.drill ?? 0,
          x,
          y,
        });
        disallowCheck(item, 'pad', `pad ${footprint.reference}.${pad.number}`);
        if (pad.drill) disallowCheck(item, 'hole', `pad ${footprint.reference}.${pad.number}`);
      }
    }
    for (const zone of board.zones)
      disallowCheck(
        itemFor({
          type: 'zone',
          net: netName(board, zone.netId),
          layer: zone.layer,
          x: zone.polygon[0]?.[0] ?? 0,
          y: zone.polygon[0]?.[1] ?? 0,
        }),
        'zone',
        `zone ${zone.name ?? netName(board, zone.netId)}`,
      );
    for (const graphic of board.graphics)
      disallowCheck(
        itemFor({
          type: graphic.kind === 'text' || graphic.kind === 'textbox' ? 'text' : 'graphic',
          layer: graphic.layer,
          value: graphic.text ?? '',
          widthMm: graphic.width,
          x: graphic.start[0],
          y: graphic.start[1],
        }),
        graphic.kind === 'text' || graphic.kind === 'textbox' ? 'text' : 'graphic',
        `${graphic.kind} on ${graphic.layer}`,
      );

    // Track geometry: segment length per segment, angle at junctions
    // where two same-net, same-layer segments share an endpoint
    // (straight = 180°, right angle = 90°, as KiCad measures it).
    for (const track of board.tracks) {
      const resolved = resolveCustomConstraints(rules, trackItem(track), undefined, board)
        .constraints.track_segment_length;
      const lengthMm = Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]);
      if (outside(lengthMm, resolved))
        push({
          severity: 'error',
          rule: 'custom_rule',
          net: netName(board, track.netId),
          x: track.start[0],
          y: track.start[1],
          message: `Custom rule "${resolved?.rule}": track segment length ${lengthMm.toFixed(3)}mm outside ${resolved?.min ?? 0}–${resolved?.max ?? '∞'}mm (${netName(board, track.netId)} on ${track.layer})`,
        });
    }
    const seenJunctions = new Set<string>();
    for (let i = 0; i < board.tracks.length; i++)
      for (let j = i + 1; j < board.tracks.length; j++) {
        const a = board.tracks[i] as Board['tracks'][number];
        const b = board.tracks[j] as Board['tracks'][number];
        if (a.netId !== b.netId || a.layer !== b.layer) continue;
        for (const aEnd of [a.start, a.end])
          for (const bEnd of [b.start, b.end]) {
            if (Math.hypot(aEnd[0] - bEnd[0], aEnd[1] - bEnd[1]) > 1e-6) continue;
            const key = `${i}:${j}:${aEnd[0]},${aEnd[1]}`;
            if (seenJunctions.has(key)) continue;
            seenJunctions.add(key);
            const aOther = aEnd === a.start ? a.end : a.start;
            const bOther = bEnd === b.start ? b.end : b.start;
            const va: [number, number] = [aOther[0] - aEnd[0], aOther[1] - aEnd[1]];
            const vb: [number, number] = [bOther[0] - bEnd[0], bOther[1] - bEnd[1]];
            const normA = Math.hypot(va[0], va[1]);
            const normB = Math.hypot(vb[0], vb[1]);
            if (normA === 0 || normB === 0) continue;
            const cos = Math.min(
              1,
              Math.max(-1, (va[0] * vb[0] + va[1] * vb[1]) / (normA * normB)),
            );
            const angleDeg = (Math.acos(cos) * 180) / Math.PI;
            const resolved = resolveCustomConstraints(rules, trackItem(a), trackItem(b), board)
              .constraints.track_angle;
            if (outside(angleDeg, resolved))
              push({
                severity: 'error',
                rule: 'custom_rule',
                net: netName(board, a.netId),
                x: aEnd[0],
                y: aEnd[1],
                message: `Custom rule "${resolved?.rule}": track angle ${angleDeg.toFixed(1)}° outside ${resolved?.min ?? 0}–${resolved?.max ?? 180}° (${netName(board, a.netId)} on ${a.layer})`,
              });
          }
      }
  }

  const excluded = (marker: DrcMarker) =>
    (options.exclusions ?? []).some(
      (exclusion) =>
        exclusion.rule === marker.rule &&
        (exclusion.message === undefined || marker.message.includes(exclusion.message)),
    );
  const ruleSeverities = new Map(
    rules.filter((rule) => rule.severity).map((rule) => [rule.name, rule.severity] as const),
  );
  return markers
    .flatMap((marker) => {
      const name = /[Cc]ustom rule "([^"]+)"/.exec(marker.message)?.[1];
      const severity = name ? ruleSeverities.get(name) : undefined;
      if (!severity) return [marker];
      if (severity === 'ignore') return [];
      return [{ ...marker, severity }];
    })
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

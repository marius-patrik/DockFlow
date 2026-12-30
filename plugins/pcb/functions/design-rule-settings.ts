import { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
import { validateDesignRuleSettings } from './validate-design-rule-settings';
/**
 * Design-rule settings engine (slice 36,
 * .agents/requirements/kicad-design-rule-settings.md): net class colours +
 * visibility, teardrop settings (global / per net class / per pad /
 * per via) with a board teardrop plan, tuning profiles (delay per
 * unit length per layer) with per-net delay maths, and via
 * protection (tenting/covering/plugging/filling, front/back +
 * per-net-class overrides). Pure functions over the board setup;
 * the server exposes them as `kicad.setup.designRules*` (auto-MCP)
 * and the Board Setup section echoes the same engine locally.
 */

import { type Board, padPosition } from './board';
import {
  type BoardDesignSetup,
  resolveNetClass,
  type TeardropShape,
  type TuningProfile,
  type ViaProtectionSide,
} from './board-setup';

/** FR4 microstrip ballpark used when no tuning profile matches a net. */
export const FALLBACK_DELAY_PS_PER_MM = 6.0;

export const VIA_PROTECTION_FIELDS = ['tenting', 'covering', 'plugging', 'filling'] as const;

export interface NetDisplay {
  netClass: string;
  colour: string | null;
  visible: boolean;
}

export function resolveNetDisplay(setup: BoardDesignSetup, net: string): NetDisplay {
  const netClass = resolveNetClass(setup, net);
  return {
    netClass: netClass.name,
    colour:
      netClass.colour && /^#[0-9a-f]{6}$/i.test(netClass.colour)
        ? netClass.colour.toLowerCase()
        : null,
    visible: netClass.visible !== false,
  };
}

export interface ResolvedTeardrop extends TeardropShape {
  decidedBy: 'pad' | 'via' | 'net-class' | 'global';
}

/** Precedence: per-pad/per-via on/off > per-net-class shape > global. */
export function resolveTeardropSettings(
  setup: BoardDesignSetup,
  net: string,
  target?: { pad?: string; via?: string },
): ResolvedTeardrop {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const { perNetClass, perPad, perVia, ...global } = settings.teardrops;
  const className = resolveNetClass(setup, net).name;
  const classOverride = perNetClass[className];
  const merged: TeardropShape = { ...global, ...classOverride };
  if (target?.pad !== undefined && target.pad in perPad)
    return { ...merged, enabled: perPad[target.pad] as boolean, decidedBy: 'pad' };
  if (target?.via !== undefined && target.via in perVia)
    return { ...merged, enabled: perVia[target.via] as boolean, decidedBy: 'via' };
  return { ...merged, decidedBy: classOverride ? 'net-class' : 'global' };
}

export interface TeardropItem {
  kind: 'pad' | 'via';
  label: string;
  net: string;
  layer: string;
  polygon: Array<[number, number]>;
  lengthMm: number;
  decidedBy: ResolvedTeardrop['decidedBy'];
}

function teardropPolygon(
  center: [number, number],
  radiusMm: number,
  direction: [number, number],
  shape: TeardropShape,
): { polygon: Array<[number, number]>; lengthMm: number } {
  const norm = Math.hypot(direction[0], direction[1]) || 1;
  const unit: [number, number] = [direction[0] / norm, direction[1] / norm];
  const normal: [number, number] = [-unit[1], unit[0]];
  const lengthMm = Math.min(shape.lengthRatio * radiusMm, shape.maxLengthMm);
  const halfWidth = (shape.widthRatio * radiusMm * 2) / 2;
  const tip: [number, number] = [
    center[0] + unit[0] * (radiusMm + lengthMm),
    center[1] + unit[1] * (radiusMm + lengthMm),
  ];
  const shoulder = (side: 1 | -1): [number, number] => [
    center[0] + normal[0] * halfWidth * side,
    center[1] + normal[1] * halfWidth * side,
  ];
  if (!shape.curved) return { polygon: [tip, shoulder(1), shoulder(-1)], lengthMm };
  const polygon: Array<[number, number]> = [tip];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const angle = Math.PI * (0.5 + t);
    const along = Math.cos(angle) * radiusMm;
    const across = Math.sin(angle) * halfWidth;
    polygon.push([
      center[0] + unit[0] * along + normal[0] * across,
      center[1] + unit[1] * along + normal[1] * across,
    ]);
  }
  return { polygon, lengthMm };
}

/**
 * Every pad/via a track ends on, with its resolved teardrop. A track
 * end counts as connected within 0.01mm of the pad/via centre on a
 * shared layer; the teardrop points along that track.
 */
export function teardropPlan(board: Board, setup: BoardDesignSetup): TeardropItem[] {
  const netName = (netId: number) => board.nets.find((net) => net.id === netId)?.name ?? '';
  const connectedTrack = (center: [number, number], layers: string[]) =>
    board.tracks.find(
      (track) =>
        layers.includes(track.layer) &&
        [track.start, track.end].some(
          (end) => Math.hypot(end[0] - center[0], end[1] - center[1]) <= 0.01,
        ),
    );
  const directionFrom = (
    center: [number, number],
    track: Board['tracks'][number],
  ): [number, number] => {
    const atStart = Math.hypot(track.start[0] - center[0], track.start[1] - center[1]) <= 0.01;
    const far = atStart ? track.end : track.start;
    return [far[0] - center[0], far[1] - center[1]];
  };
  const items: TeardropItem[] = [];
  for (const footprint of board.footprints)
    for (const pad of footprint.pads) {
      const label = `${footprint.reference}.${pad.number}`;
      const resolved = resolveTeardropSettings(setup, netName(pad.netId), { pad: label });
      if (!resolved.enabled || !resolved.pads) continue;
      const center = padPosition(footprint, pad);
      const track = connectedTrack(center, pad.layers);
      if (!track) continue;
      const radius = Math.max(pad.width, pad.height) / 2;
      const { polygon, lengthMm } = teardropPolygon(
        center,
        radius,
        directionFrom(center, track),
        resolved,
      );
      items.push({
        kind: 'pad',
        label,
        net: netName(pad.netId),
        layer: track.layer,
        polygon,
        lengthMm,
        decidedBy: resolved.decidedBy,
      });
    }
  for (const via of board.vias) {
    const resolved = resolveTeardropSettings(setup, netName(via.netId), { via: via.uuid });
    if (!resolved.enabled || !resolved.vias) continue;
    const center: [number, number] = [via.x, via.y];
    const track = connectedTrack(center, [...via.layers]);
    if (!track) continue;
    const { polygon, lengthMm } = teardropPolygon(
      center,
      via.size / 2,
      directionFrom(center, track),
      resolved,
    );
    items.push({
      kind: 'via',
      label: via.uuid,
      net: netName(via.netId),
      layer: track.layer,
      polygon,
      lengthMm,
      decidedBy: resolved.decidedBy,
    });
  }
  return items;
}

export function resolveTuningProfile(setup: BoardDesignSetup, net: string): TuningProfile | null {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const className = resolveNetClass(setup, net).name;
  return settings.tuningProfiles.find((profile) => profile.netClasses.includes(className)) ?? null;
}

export interface NetDelay {
  net: string;
  profile: string | null;
  lengthMm: number;
  delayPs: number;
  byLayer: Array<{ layer: string; lengthMm: number; delayPsPerMm: number; delayPs: number }>;
  /** True when no tuning profile matched and the fallback delay was used. */
  fallback: boolean;
}

export function netDelayPs(board: Board, setup: BoardDesignSetup, net: string): NetDelay {
  const profile = resolveTuningProfile(setup, net);
  const netId = board.nets.find((entry) => entry.name === net)?.id;
  const perLayer = new Map<string, number>();
  for (const track of board.tracks) {
    if (track.netId !== netId) continue;
    const length = Math.hypot(track.end[0] - track.start[0], track.end[1] - track.start[1]);
    perLayer.set(track.layer, (perLayer.get(track.layer) ?? 0) + length);
  }
  const byLayer = [...perLayer.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([layer, lengthMm]) => {
      const delayPsPerMm =
        profile?.layerDelayPsPerMm[layer] ??
        profile?.defaultDelayPsPerMm ??
        FALLBACK_DELAY_PS_PER_MM;
      return { layer, lengthMm, delayPsPerMm, delayPs: lengthMm * delayPsPerMm };
    });
  return {
    net,
    profile: profile?.name ?? null,
    lengthMm: byLayer.reduce((sum, entry) => sum + entry.lengthMm, 0),
    delayPs: byLayer.reduce((sum, entry) => sum + entry.delayPs, 0),
    byLayer,
    fallback: profile === null,
  };
}

export interface ResolvedViaProtection {
  front: ViaProtectionSide;
  back: ViaProtectionSide;
  decidedBy: 'net-class' | 'global';
}

export function resolveViaProtection(setup: BoardDesignSetup, net: string): ResolvedViaProtection {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const className = resolveNetClass(setup, net).name;
  const override = settings.viaProtection.perNetClass[className];
  return {
    front: { ...settings.viaProtection.front, ...override?.front },
    back: { ...settings.viaProtection.back, ...override?.back },
    decidedBy: override ? 'net-class' : 'global',
  };
}

export function designRuleSettingsReport(board: Board, setup: BoardDesignSetup) {
  const settings = normalizeDesignRuleSettings(setup.designRules);
  const plan = teardropPlan(board, setup);
  const netName = (netId: number) => board.nets.find((net) => net.id === netId)?.name ?? '';
  const protectionCounts = { front: 0, back: 0, tented: 0, covered: 0, plugged: 0, filled: 0 };
  for (const via of board.vias) {
    const resolved = resolveViaProtection(setup, netName(via.netId));
    if (via.layers.includes('F.Cu')) protectionCounts.front++;
    if (via.layers.includes('B.Cu')) protectionCounts.back++;
    if (resolved.front.tenting || resolved.back.tenting) protectionCounts.tented++;
    if (resolved.front.covering || resolved.back.covering) protectionCounts.covered++;
    if (resolved.front.plugging || resolved.back.plugging) protectionCounts.plugged++;
    if (resolved.front.filling || resolved.back.filling) protectionCounts.filled++;
  }
  return {
    settings,
    problems: validateDesignRuleSettings(setup),
    teardrops: plan,
    teardropCounts: {
      pads: plan.filter((item) => item.kind === 'pad').length,
      vias: plan.filter((item) => item.kind === 'via').length,
    },
    delays: board.nets
      .filter((net) => net.id !== 0)
      .map((net) => netDelayPs(board, setup, net.name)),
    viaProtectionCounts: protectionCounts,
    hiddenNetClasses: setup.netClasses
      .filter((netClass) => netClass.visible === false)
      .map((netClass) => netClass.name),
    netDisplay: board.nets
      .filter((net) => net.id !== 0)
      .map((net) => ({ net: net.name, ...resolveNetDisplay(setup, net.name) })),
  };
}
export { defaultDesignRuleSettings } from './default-design-rule-settings';
export { normalizeDesignRuleSettings } from './normalize-design-rule-settings';
export { validateDesignRuleSettings } from './validate-design-rule-settings';

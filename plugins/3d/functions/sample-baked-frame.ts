import { bakedFrame } from './baked-frame';
import type {
  SimulationBake,
  ZoneIssue,
  ZoneState,
  ZoneStateItem,
  ZoneStateValue,
} from './simulation-repeat-zones';
import { validateZoneState } from './validate-zone-state';

/**
 * Scrub a bake at a fractional frame (subframe interpolation):
 * float/vector items lerp between the bracketing frames, int
 * items lerp then round, bool items hold the earlier frame until
 * the next. Refuses stale inputs and frames outside the bake,
 * exactly like `bakedFrame`.
 */
export function sampleBakedFrame(
  items: readonly ZoneStateItem[],
  bake: SimulationBake,
  frame: number,
  currentInputKey: string,
): { ok: boolean; issues: ZoneIssue[]; state: ZoneState | undefined } {
  if (!Number.isFinite(frame) || frame < bake.startFrame || frame > bake.endFrame) {
    return {
      ok: false,
      issues: [
        {
          code: 'bake-frame-missing',
          message: `Frame ${frame} is outside the baked range ${bake.startFrame}..${bake.endFrame}.`,
        },
      ],
      state: undefined,
    };
  }
  const lower = Math.floor(frame);
  const upper = Math.min(lower + 1, bake.endFrame);
  const from = bakedFrame(bake, lower, currentInputKey);
  if (!from.ok || !from.state) return from;
  if (upper === lower || frame === lower) return from;
  const to = bakedFrame(bake, upper, currentInputKey);
  if (!to.ok || !to.state) return to;
  const fromState = from.state;
  const toState = to.state;
  const endpointIssues = [
    ...validateZoneState(items, fromState),
    ...validateZoneState(items, toState),
  ];
  if (endpointIssues.length > 0) return { ok: false, issues: endpointIssues, state: undefined };
  const t = frame - lower;
  const state: Record<string, ZoneStateValue> = {};
  for (const item of items) {
    const a = fromState[item.name] as ZoneStateValue;
    const b = toState[item.name] as ZoneStateValue;
    switch (item.type) {
      case 'float':
        state[item.name] = (a as number) + ((b as number) - (a as number)) * t;
        break;
      case 'int':
        state[item.name] = Math.round((a as number) + ((b as number) - (a as number)) * t);
        break;
      case 'bool':
        state[item.name] = a;
        break;
      case 'vector': {
        const av = a as readonly [number, number, number];
        const bv = b as readonly [number, number, number];
        state[item.name] = [
          av[0] + (bv[0] - av[0]) * t,
          av[1] + (bv[1] - av[1]) * t,
          av[2] + (bv[2] - av[2]) * t,
        ];
        break;
      }
    }
  }
  return { ok: true, issues: [], state };
}

/** One-bake memory cache: store, read/scrub, free, status readout. */

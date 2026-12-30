import type {
  CadHoleDepthType,
  CadHoleFit,
  HolePlan,
  HolePlanInput,
  ResolvedThread,
} from './hole-thread';
import { round3 } from './hole-thread-round3';
import { resolveThread } from './resolve-thread';
import { threadCallout } from './thread-callout';

/** Resolve a hole feature into centres + cut diameter + depth type. */
export function resolveHolePlan(hole: HolePlanInput): HolePlan {
  const warnings: string[] = [];
  const fit: CadHoleFit = hole.fit ?? 'none';
  let diameter = hole.diameter;
  let thread: ResolvedThread | undefined;
  if (fit !== 'none') {
    thread = resolveThread(hole.thread);
    warnings.push(...thread.warnings);
    if (fit === 'clearance') diameter = thread.clearance[hole.clearanceGrade ?? 'normal'];
    else if (fit === 'tapped') diameter = thread.tapDrill;
    else diameter = thread.minor;
  }
  if (!(diameter > 0)) {
    warnings.push('hole diameter must be positive, using 1');
    diameter = 1;
  }
  const centres: Array<[number, number]> = [hole.position];
  for (const p of hole.placements ?? []) {
    if (Array.isArray(p) && p.every((v) => Number.isFinite(v))) centres.push([p[0], p[1]]);
    else warnings.push('dropped a non-finite placement centre');
  }
  if (hole.concentric) {
    const { centre, radius, count } = hole.concentric;
    const n = Math.max(1, Math.min(64, Math.floor(count) || 1));
    if (!(radius > 0)) warnings.push('concentric radius must be positive');
    else {
      centres.length = 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        centres.push([
          round3(centre[0] + radius * Math.cos(a)),
          round3(centre[1] + radius * Math.sin(a)),
        ]);
      }
    }
  }
  const depthType: CadHoleDepthType =
    hole.depthType ?? (hole.throughAll ? 'through-all' : 'distance');
  if (depthType === 'to-object' && !Number.isFinite(hole.targetZ)) {
    warnings.push('to-object depth needs targetZ; falling back to distance');
  }
  return {
    centres,
    diameter: round3(diameter),
    depthType: depthType === 'to-object' && !Number.isFinite(hole.targetZ) ? 'distance' : depthType,
    callout: thread ? threadCallout(thread.spec, { depth: hole.depth }) : undefined,
    thread,
    warnings,
  };
}

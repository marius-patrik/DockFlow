import {
  FILTER_CATALOGUE,
  FILTER_GROUPS,
  filterById,
  filterCatalogueSummary,
} from '@dockflow/plugin-image/functions/image-filter-catalogue';
import { applyFilterRaw, type FilterId } from './image-filters';

/**
 * Slice 20 server side: filter-by-filter verification (§35). Every
 * catalogue filter runs on a deterministic reference image three ways —
 * destructive, smart (50% opacity, must attenuate), and masked (left-half
 * selection, right half must stay byte-identical) — plus a determinism
 * re-run and alpha preservation. Contract:
 * .agents/requirements/image-filter-verification.md.
 */

export { filterCatalogueSummary };

const W = 96;
const H = 72;

/** Deterministic reference: gradient, shapes, checker, seeded noise. */
export function referenceImage(): { data: Buffer; width: number; height: number } {
  const data = Buffer.alloc(W * H * 4);
  let a = 123456789;
  const rand = () => {
    a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff;
    return a / 0x7fffffff;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let r = (x / W) * 255;
      let g = (y / H) * 255;
      let b = ((x >> 3) + (y >> 3)) % 2 ? 205 : 55;
      if (Math.hypot(x - 30, y - 26) < 15) [r, g, b] = [225, 70, 60];
      if (Math.hypot(x - 66, y - 46) < 12) [r, g, b] = [50, 90, 230];
      if (x > 58 && x < 88 && y > 8 && y < 24) [r, g, b] = [240, 205, 60];
      const n = (rand() * 2 - 1) * 26;
      data[i] = Math.max(0, Math.min(255, Math.round(r + n)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g + n)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b + n)));
      data[i + 3] = 255;
    }
  return { data, width: W, height: H };
}

export interface FilterVerification {
  id: string;
  label: string;
  group: string;
  pass: boolean;
  changedShare: number;
  deterministic: boolean;
  smartAttenuates: boolean;
  maskRespected: boolean;
  alphaPreserved: boolean;
  evidence: string;
}

const meanAbsDiff = (a: Buffer, b: Buffer) => {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4)
    sum +=
      Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!);
  return sum / (a.length / 4) / 3;
};

export function verifyFilter(id: string): FilterVerification {
  const entry = filterById(id);
  if (!entry) throw new Error(`Unknown filter ${id}`);
  const { data, width, height } = referenceImage();
  const params = entry.defaults;
  const destructive = applyFilterRaw(Buffer.from(data), width, height, id as FilterId, params);
  const rerun = applyFilterRaw(Buffer.from(data), width, height, id as FilterId, params);
  const smart = applyFilterRaw(Buffer.from(data), width, height, id as FilterId, params, null, 0.5);
  const mask = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width / 2; x++) mask[y * width + x] = 1;
  const masked = applyFilterRaw(Buffer.from(data), width, height, id as FilterId, params, mask);

  let changed = 0;
  let alphaPreserved = true;
  for (let i = 0; i < data.length; i += 4) {
    if (
      Math.abs(destructive[i]! - data[i]!) +
        Math.abs(destructive[i + 1]! - data[i + 1]!) +
        Math.abs(destructive[i + 2]! - data[i + 2]!) >
      12
    )
      changed++;
    if (destructive[i + 3] !== 255) alphaPreserved = false;
  }
  const changedShare = changed / (width * height);
  const deterministic = destructive.equals(rerun);
  const destructiveDiff = meanAbsDiff(destructive, data);
  const smartDiff = meanAbsDiff(smart, data);
  const smartAttenuates = smartDiff < destructiveDiff && smartDiff > 0;
  let maskRespected = true;
  for (let y = 0; y < height && maskRespected; y++)
    for (let x = width / 2; x < width; x++) {
      const i = (y * width + x) * 4;
      if (masked[i] !== data[i] || masked[i + 1] !== data[i + 1] || masked[i + 2] !== data[i + 2]) {
        maskRespected = false;
        break;
      }
    }
  const pass =
    changedShare > 0.005 && deterministic && smartAttenuates && maskRespected && alphaPreserved;
  return {
    id,
    label: entry.label,
    group: entry.group,
    pass,
    changedShare: Math.round(changedShare * 1000) / 1000,
    deterministic,
    smartAttenuates,
    maskRespected,
    alphaPreserved,
    evidence:
      `${(changedShare * 100).toFixed(1)}% pixels changed, mean Δ ${destructiveDiff.toFixed(1)} ` +
      `destructive vs ${smartDiff.toFixed(1)} smart@50%, deterministic ${deterministic}, ` +
      `mask ${maskRespected}, alpha ${alphaPreserved}`,
  };
}

export function verifyFilters(group?: string) {
  const groups = FILTER_GROUPS.filter((g) => !group || g.group === group).map(({ group: name }) => {
    const results = FILTER_CATALOGUE.filter((f) => f.group === name).map((f) => verifyFilter(f.id));
    return {
      group: name,
      passed: results.filter((r) => r.pass).length,
      failed: results.filter((r) => !r.pass).length,
      results,
    };
  });
  return {
    total: groups.reduce((n, g) => n + g.results.length, 0),
    passed: groups.reduce((n, g) => n + g.passed, 0),
    failed: groups.reduce((n, g) => n + g.failed, 0),
    groups,
  };
}

import type { CadThreadSpec } from '../cad-types';
import {
  type CadThreadStandard,
  type ResolvedThread,
  THREAD_CATALOGUE,
  THREAD_CLASSES,
} from './hole-thread';
import { round3 } from './hole-thread-round3';

/** Junk-tolerant thread lookup; unknown size falls back to the
 * standard's first size with a warning, never throws. */
export function resolveThread(spec: Partial<CadThreadSpec> | undefined): ResolvedThread {
  const warnings: string[] = [];
  const standard: CadThreadStandard =
    spec?.standard && spec.standard in THREAD_CATALOGUE ? spec.standard : 'iso-metric';
  if (spec?.standard && spec.standard !== standard) {
    warnings.push(`unknown thread standard ${String(spec.standard)}, using iso-metric`);
  }
  const sizes = THREAD_CATALOGUE[standard];
  const wanted = typeof spec?.size === 'string' ? spec.size.trim() : '';
  const found =
    sizes.find((s) => s.size.toLowerCase() === wanted.toLowerCase()) ??
    sizes.find(
      (s) => s.size.toLowerCase().replace(/\s+/g, '') === wanted.toLowerCase().replace(/\s+/g, ''),
    );
  if (!found && wanted)
    warnings.push(`unknown ${standard} size ${wanted}, using ${sizes[0]?.size}`);
  const entry = found ?? sizes[0];
  if (!entry) throw new Error('empty thread catalogue');
  const cls = spec?.class?.trim();
  if (cls && !THREAD_CLASSES[standard].includes(cls)) {
    warnings.push(
      `class ${cls} is not a ${standard} class (${THREAD_CLASSES[standard].join(', ')})`,
    );
  }
  return {
    spec: {
      standard,
      size: entry.size,
      class: cls || undefined,
      handedness: spec?.handedness === 'left' ? 'left' : 'right',
      modelled: spec?.modelled === true,
    },
    nominal: entry.nominal,
    pitch: round3(entry.pitch),
    minor: round3(entry.nominal - 1.0825 * entry.pitch),
    tapDrill: round3(entry.tapDrill),
    clearance: {
      close: round3(entry.clearance.close),
      normal: round3(entry.clearance.normal),
      free: round3(entry.clearance.free),
    },
    tapered: standard === 'npt',
    warnings,
  };
}

import type { CadThreadSpec } from '../cad-types';
import { round3 } from './hole-thread-round3';
import { resolveThread } from './resolve-thread';

/** Drawing callout, e.g. `M6×1.0-6H`, `1/4-20 UNC-2B LH`, `G1/4`, `1/4-18 NPT`. */
export function threadCallout(
  spec: Partial<CadThreadSpec> | undefined,
  opts?: { depth?: number | undefined; internal?: boolean | undefined },
): string {
  const r = resolveThread(spec);
  const { standard, size } = r.spec;
  const cls =
    r.spec.class ??
    (standard === 'iso-metric'
      ? opts?.internal === false
        ? '6g'
        : '6H'
      : standard === 'unc' || standard === 'unf'
        ? opts?.internal === false
          ? '2A'
          : '2B'
        : undefined);
  let base: string;
  if (standard === 'iso-metric')
    base = `${size}×${r.pitch.toFixed(r.pitch < 1 ? 2 : 1)}${cls ? `-${cls}` : ''}`;
  else if (standard === 'unc' || standard === 'unf')
    base = `${size} ${standard.toUpperCase()}${cls ? `-${cls}` : ''}`;
  else base = size;
  if (r.spec.handedness === 'left') base += ' LH';
  if (opts?.depth && opts.depth > 0) base += ` ↧${round3(opts.depth)}`;
  return base;
}

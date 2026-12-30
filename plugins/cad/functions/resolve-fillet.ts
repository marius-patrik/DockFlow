import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadFaceSet, CadFilletFeature, CadFilletMode } from './cad-types';
import { FACE_SETS, FILLET_MODES, type ResolvedFillet } from './dress-up';
import { finite } from './dress-up-finite';
import { positive } from './dress-up-positive';
import { normaliseStations } from './normalise-stations';
import { radiusAtStation } from './radius-at-station';
import { radiusFromChord } from './radius-from-chord';

export function resolveFillet(
  feature: PartialUndefined<CadFilletFeature> & { radius: number },
): ResolvedFillet {
  const warnings: string[] = [];
  const mode: CadFilletMode = FILLET_MODES.includes(feature.mode as CadFilletMode)
    ? (feature.mode as CadFilletMode)
    : 'constant';
  let radius = positive(feature.radius, 1);
  if (feature.radius !== undefined && !(finite(feature.radius, 0) > 0)) {
    warnings.push('fillet radius must be positive; using 1');
  }
  if (mode === 'chord') {
    const chord = positive(feature.chordLength, 0);
    if (chord > 0) radius = radiusFromChord(chord, feature.dihedralDeg);
    else warnings.push('chord mode without chordLength; using radius');
  }

  let law = normaliseStations(feature.stations, warnings);
  if (law.length === 1) {
    warnings.push('single station treated as constant radius');
    radius = law[0]?.radius ?? 0;
    law = [];
  }
  if (law.length === 0 && mode === 'variable') {
    const end = positive(feature.radiusEnd, radius);
    if (end !== radius) {
      law = [
        { at: 0, radius },
        { at: 1, radius: end },
      ];
    }
  }

  const setback = finite(feature.cornerSetback, 0);
  if (setback > 0) {
    const clamped = Math.min(0.45, setback);
    if (clamped !== setback) warnings.push('corner setback clamped to 0.45');
    const cornerRadius = positive(feature.setbackRadius, radius * 0.25);
    const base =
      law.length > 0
        ? law
        : [
            { at: 0, radius },
            { at: 1, radius },
          ];
    const merged = new Map<number, number>();
    for (const s of base) merged.set(s.at, s.radius);
    merged.set(0, cornerRadius);
    merged.set(clamped, radiusAtStation(base, clamped));
    merged.set(1 - clamped, radiusAtStation(base, 1 - clamped));
    merged.set(1, cornerRadius);
    law = [...merged.entries()].sort((a, b) => a[0] - b[0]).map(([at, r]) => ({ at, radius: r }));
  }

  const faceSet: CadFaceSet = FACE_SETS.includes(feature.faceSet as CadFaceSet)
    ? (feature.faceSet as CadFaceSet)
    : 'top';
  if ((mode === 'face' || mode === 'full-round') && !feature.faceSet) {
    warnings.push(`${mode} fillet without faceSet; using top`);
  }
  const at = (t: number) => (law.length > 0 ? radiusAtStation(law, t) : radius);
  return {
    mode,
    radius,
    law,
    faceSet,
    tangentChain: feature.tangentChain === true,
    continuity: feature.continuity === 'curvature' ? 'curvature' : 'tangent',
    radiusAtStart: at(0),
    radiusAtMiddle: at(0.5),
    radiusAtEnd: at(1),
    warnings,
  };
}

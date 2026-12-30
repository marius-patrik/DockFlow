import { arcTargetEnergy } from './arc-target-energy';
import { foldedBpmDeltaPct } from './folded-bpm-delta-pct';
import { keyRelation } from './key-relation';
import { type AutomixTrack, type EnergyArc, KEY_SCORE, type TransitionPlan } from './music-automix';

export function scoreTransition(
  from: AutomixTrack,
  to: AutomixTrack,
  options: { arc?: EnergyArc; position?: number; length?: number } = {},
): TransitionPlan {
  const relation = keyRelation(from.musicalKey, to.musicalKey);
  let score = KEY_SCORE[relation];

  let bpmDeltaPct: number | null = null;
  let tempoAdjustPct: number | null = null;
  if (from.bpm && to.bpm) {
    bpmDeltaPct = foldedBpmDeltaPct(from.bpm, to.bpm);
    const abs = Math.abs(bpmDeltaPct);
    score += abs <= 1 ? 35 : abs <= 3 ? 32 : abs <= 6 ? 26 : abs <= 10 ? 17 : abs <= 16 ? 8 : 0;
    tempoAdjustPct = Math.abs(bpmDeltaPct) <= 8 ? Math.round(-bpmDeltaPct * 10) / 10 : null;
  } else {
    score += 14;
  }

  let energyDelta: number | null = null;
  if (from.energy !== null && to.energy !== null) {
    energyDelta = Math.round((to.energy - from.energy) * 100) / 100;
    const target = arcTargetEnergy(
      options.arc ?? 'flat',
      options.position ?? 1,
      options.length ?? 2,
    );
    const arcMiss = Math.abs(to.energy - target);
    score += Math.max(0, 15 - arcMiss * 30 - Math.abs(energyDelta) * 8);
  } else {
    score += 7;
  }

  let loudnessDeltaDb: number | null = null;
  if (from.loudnessLufs !== null && to.loudnessLufs !== null) {
    loudnessDeltaDb = Math.round((to.loudnessLufs - from.loudnessLufs) * 10) / 10;
    score += Math.max(0, 10 - Math.abs(loudnessDeltaDb) * 1.6);
  } else {
    score += 5;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));

  const beatmatched = bpmDeltaPct !== null && Math.abs(bpmDeltaPct) <= 6;
  const crossfadeSec =
    beatmatched && relation !== 'clash' ? 12 : score >= 70 ? 8 : score >= 45 ? 5 : 2;
  const curve = beatmatched ? 'equal-power' : score >= 45 ? 's-curve' : 'linear';
  const outro = from.outroSilenceSec ?? 0;
  const intro = to.introSilenceSec ?? 0;
  return {
    fromId: from.id,
    toId: to.id,
    score,
    keyRelation: relation,
    bpmDeltaPct,
    tempoAdjustPct,
    energyDelta,
    loudnessDeltaDb,
    crossfadeSec,
    curve,
    startBeforeEndSec:
      Math.round((crossfadeSec + Math.min(outro, 10) - Math.min(intro, 5)) * 10) / 10,
  };
}

import type { Board } from './board';
import type { BoardDesignSetup } from './board-setup';
import { FALLBACK_DELAY_PS_PER_MM, type NetDelay } from './design-rule-settings';
import { resolveTuningProfile } from './resolve-tuning-profile';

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

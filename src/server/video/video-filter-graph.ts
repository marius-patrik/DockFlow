import { displayGraphStages, normalizeEffects } from '../../lib/video-display';
import { filterChain } from './filter-chain';
import type { Rendition, VideoOptions } from './video-types';

export function videoFilterGraph(
  options: VideoOptions,
  rendition: Rendition | null,
  inputLabel: string,
  logoAbsPath: string | null,
  extraBefore: string[] = [],
  finalLabel = 'vout',
): { vf: string } | { complex: string; out: string } {
  const base = filterChain(options, rendition, extraBefore);
  const stages = displayGraphStages(normalizeEffects(options.effects), logoAbsPath);
  if (stages.length === 0) return { vf: base };
  let graph = `[${inputLabel}]${base}[stage0]`;
  stages.forEach((stage, index) => {
    const last = index === stages.length - 1;
    graph += `;${stage.graph
      .replace('[in]', `[stage${index}]`)
      .replace('[out]', last ? `[${finalLabel}]` : `[stage${index + 1}]`)}`;
  });
  return { complex: graph, out: finalLabel };
}
/**
 * Audio-delay filter (slice 9 synchronisation): adelay pads silence,
 * atrim+asetpts advances. Exported for smoke.
 */

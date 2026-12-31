import { exportVideoPlan } from '@dockflow/lib/export-video-plan';
import type { SlideDeck } from '@dockflow/lib/slide/slide-model';

export function recordSummary(deck: SlideDeck): string {
  const narrated = deck.slides.filter((s) => s.recording.narrationDataUrl).length;
  const timed = deck.slides.filter((s) => s.transition.advanceAfterMs > 0).length;
  const plan = exportVideoPlan(deck);
  return `${narrated}/${deck.slides.length} narrated, ${timed} timed, export ${plan.quality} ${plan.format} ${Math.round(plan.totalMs / 1000)}s`;
}

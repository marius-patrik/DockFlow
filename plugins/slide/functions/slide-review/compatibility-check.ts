import type { SlideDeck } from '../slide-model';

export function compatibilityCheck(deck: SlideDeck): string[] {
  const warnings: string[] = [];
  const kinds = new Set(deck.slides.flatMap((s) => s.shapes.map((sh) => sh.kind)));
  if (kinds.has('smartart'))
    warnings.push('SmartArt exports as grouped shapes in older PowerPoint');
  if (kinds.has('cameo')) warnings.push('Cameo camera placeholders need PowerPoint 365');
  if (kinds.has('video') || kinds.has('audio'))
    warnings.push('Embedded media increases file size and may not play in older versions');
  if (deck.slides.some((s) => s.recording.narrationDataUrl))
    warnings.push('Recorded narration is embedded per slide');
  if (deck.reviewRevisions.some((r) => r.status === 'pending'))
    warnings.push('Pending compare revisions are not in PPTX export');
  return warnings;
}

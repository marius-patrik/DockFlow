import { normalizeEquationGallery } from './normalize-equation-gallery';
import { type EquationPreset, equationPreview } from './symbols';

export function saveEquationToGallery(
  gallery: unknown,
  label: string,
  source: string,
): EquationPreset[] {
  const current = normalizeEquationGallery(gallery);
  const trimmed = source.trim().slice(0, 500);
  if (!trimmed || current.some((entry) => entry.source === trimmed)) return current;
  return normalizeEquationGallery([
    ...current,
    {
      id: `user-${current.length + 1}-${trimmed.length}`,
      label: label.trim() || equationPreview(trimmed),
      source: trimmed,
    },
  ]);
}

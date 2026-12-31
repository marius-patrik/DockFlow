import { type EquationPreset, equationPreview } from './symbols';

export function normalizeEquationGallery(value: unknown): EquationPreset[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const gallery: EquationPreset[] = [];
  for (const entry of value) {
    const raw = (entry ?? {}) as Partial<EquationPreset>;
    const source = typeof raw.source === 'string' ? raw.source.slice(0, 500).trim() : '';
    if (!source || seen.has(source)) continue;
    seen.add(source);
    gallery.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : `user-${gallery.length + 1}`,
      label:
        typeof raw.label === 'string' && raw.label
          ? raw.label.slice(0, 80)
          : equationPreview(source),
      source,
    });
    if (gallery.length >= 100) break;
  }
  return gallery;
}

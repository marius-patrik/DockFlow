import { newId, type VectorDocument } from './model';

export function savePerspectivePreset(doc: VectorDocument, name: string): VectorDocument {
  const clean = name.trim().slice(0, 80) || 'Perspective preset';
  const presets = (doc.perspectivePresets ?? []).filter((p) => p.name !== clean);
  presets.push({
    id: newId('perspective-preset'),
    name: clean,
    grid: { ...doc.perspective, presetName: clean },
  });
  return { ...doc, perspectivePresets: presets };
}

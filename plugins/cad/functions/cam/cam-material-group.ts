import type { CamMaterialGroup } from './cam-catalogue';

export function camMaterialGroup(materialId: string): CamMaterialGroup {
  const id = materialId.toLowerCase();
  if (id.includes('aluminium') || id.includes('aluminum')) return 'aluminium';
  if (id.includes('stainless')) return 'stainless';
  if (id.includes('titanium')) return 'titanium';
  if (id.includes('brass') || id.includes('copper') || id.includes('bronze')) return 'brass';
  if (id.includes('abs') || id.includes('pla') || id.includes('nylon') || id.includes('acrylic'))
    return 'plastic';
  if (id.includes('wood') || id.includes('oak') || id.includes('pine') || id.includes('mdf'))
    return 'wood';
  return 'steel';
}

import type { CadDesign, CadElectronicsLink } from '../cad-types';

export function findElectronicsLink(design: CadDesign, linkId?: string): CadElectronicsLink | null {
  const links = design.electronicsLinks ?? [];
  return links.find((l) => l.id === linkId) ?? links[0] ?? null;
}

import type { CadElectronicsLink, CadSimulationStudy } from '../cad-types';
import { componentBox } from './component-box';

/**
 * Cooling handoff (§11): a thermal study whose heat-source loads are
 * the dissipating components, positioned at their placed centres.
 */
export function coolingStudy(link: CadElectronicsLink): CadSimulationStudy {
  const dissipating = link.components.filter((c) => (c.powerW ?? 0) > 0);
  return {
    id: `cooling-${link.id}`,
    name: `${link.name} cooling`,
    type: 'thermal',
    loads: dissipating.map((component, i) => {
      const box = componentBox(link, component);
      return {
        id: `heat-${i}`,
        kind: 'heat-source' as const,
        selector: {
          kind: 'sphere' as const,
          centre: [
            (box.min[0] + box.max[0]) / 2,
            (box.min[1] + box.max[1]) / 2,
            (box.min[2] + box.max[2]) / 2,
          ] as [number, number, number],
          radius: Math.max(1, component.widthMm / 2),
        },
        magnitude: component.powerW,
      };
    }),
    constraints: [
      { id: 'ambient', kind: 'fixed', selector: { kind: 'all' }, displacement: [0, 0, 0] },
    ],
  };
}

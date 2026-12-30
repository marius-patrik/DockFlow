import type { CadBodyResult, CadDesign, CadKernelBody } from '../cad-types';
import { bodiesForComponent } from './bodies-for-component';
import { componentMaterial } from './component-material';
import { findMaterial } from './find-material';
import { isRootComponent } from './is-root-component';
import { massGrams } from './mass-grams';

/**
 * Reconcile body metadata with the kernel split of one component:
 * metadata order maps to kernel solids in compound order; extra
 * kernel solids synthesise BodyN records, extra metadata rows keep
 * their identity with no geometry. Material resolution is per body,
 * then component override, then design body material.
 */
export function reconcileBodies(
  design: CadDesign,
  kernelBodies: CadKernelBody[],
  componentId?: string,
): CadBodyResult[] {
  const metadata = bodiesForComponent(design, componentId);
  const count = Math.max(metadata.length, kernelBodies.length);
  const rows: CadBodyResult[] = [];
  for (let index = 0; index < count; index++) {
    const body = metadata[index];
    const kernel = kernelBodies[index];
    const material = body?.materialId
      ? findMaterial(design, body.materialId)
      : componentMaterial(design, isRootComponent(componentId) ? undefined : componentId);
    rows.push({
      index,
      kind: kernel?.kind ?? 'solid',
      mass: kernel?.mass ?? {
        volume: 0,
        area: 0,
        centroid: [0, 0, 0],
        inertia: [0, 0, 0],
        bbox: { min: [0, 0, 0], max: [0, 0, 0] },
      },
      bodyId:
        body?.id ?? `body-${isRootComponent(componentId) ? 'root' : componentId}-${index + 1}`,
      name: body?.name ?? `Body${index + 1}`,
      componentId: isRootComponent(componentId) ? undefined : componentId,
      materialId: material?.id,
      materialName: material?.name,
      visible: body?.visible ?? true,
      massGrams: kernel ? massGrams(kernel.mass.volume, material) : null,
    });
  }
  return rows;
}

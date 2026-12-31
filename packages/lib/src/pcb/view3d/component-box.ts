import type { FootprintInstance } from '@dockflow/lib/pcb/board';
import { componentHeight } from '@dockflow/lib/pcb/view3d/component-height';
import type { SceneBox, View3dOptions } from '@dockflow/lib/pcb/view3d/view3d-types';

export function componentBox(
  fp: FootprintInstance,
  options: View3dOptions,
  thickness: number,
): SceneBox {
  const model = options.models?.[fp.reference];
  const side = fp.layer.startsWith('B.') ? 'bottom' : 'top';
  const scale = model?.scale ?? [1, 1, 1];
  const height = (model?.height ?? componentHeight(fp.libId)) * scale[2];
  const width = Math.max(0.4, fp.courtyardWidth - 0.5) * scale[0];
  const depth = Math.max(0.4, fp.courtyardHeight - 0.5) * scale[1];
  const explode = (options.explode ?? 0) * 12;
  const offset = model?.offset ?? [0, 0, 0];
  const z =
    side === 'top'
      ? height / 2 + explode + offset[2]
      : -thickness - height / 2 - explode + offset[2];
  return {
    id: `component:${fp.uuid}`,
    kind: model?.missing ? 'placeholder' : 'component',
    center: [fp.x + offset[0], fp.y + offset[1], z],
    size: [width, depth, height],
    angle: fp.angle + (model?.rotation?.[2] ?? 0),
    colour: model?.missing ? '#f59e0b' : '#26262b',
    reference: fp.reference,
    layer: fp.layer,
    side,
  };
}

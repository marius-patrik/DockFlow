import type { Board } from '@dockflow/lib/pcb/board';
import { boxMesh } from '@dockflow/lib/pcb/box-mesh';
import { exportStepMeshes } from '@dockflow/lib/pcb/export-step-meshes';
import type { ModelMesh, Vec3 } from '@dockflow/lib/pcb/model-mesh';
import { buildBoardScene } from '@dockflow/lib/pcb/view3d/build-board-scene';
import { rotate } from '@dockflow/lib/pcb/view3d/rotate';
import type { ExportStepOptions } from '@dockflow/lib/pcb/view3d/view3d-types';

/**
 * Board STEP export (AP214 faceted): substrate plus component bodies —
 * parsed model meshes when supplied, estimated boxes otherwise —
 * with include/exclude reference filtering. STEP y is negated from
 * board y (board y down, STEP y up).
 */
export function exportBoardStep(board: Board, options: ExportStepOptions = {}): string {
  const scene = buildBoardScene(board, {
    ...options,
    showCopper: false,
    showSilk: false,
    showPaste: false,
    showComponents: options.includeComponents !== false,
  });
  const only = options.onlyReferences ? new Set(options.onlyReferences) : null;
  const exclude = new Set(options.excludeReferences ?? []);
  const meshes: ModelMesh[] = [];
  for (const box of scene.boxes) {
    if (box.kind === 'enclosure') continue;
    if (box.reference && only && !only.has(box.reference)) continue;
    if (box.reference && exclude.has(box.reference)) continue;
    const source = box.mesh ?? boxMesh(box.reference ?? box.id, box.center, box.size, box.colour);
    // Rotate box bodies by the footprint angle; meshes are pre-placed.
    const rotated = box.mesh
      ? source
      : {
          ...source,
          vertices: source.vertices.map((v) => {
            const [rx, ry] = rotate(v[0] - box.center[0], v[1] - box.center[1], box.angle);
            return [box.center[0] + rx, box.center[1] + ry, v[2]] as Vec3;
          }),
        };
    meshes.push({
      ...rotated,
      name: box.reference ?? box.id,
      vertices: rotated.vertices.map((v) => [v[0], -v[1], v[2]] as Vec3),
      faces: rotated.faces.map((face) => [face[0], face[2], face[1]] as [number, number, number]),
    });
  }
  return exportStepMeshes(meshes, options.projectName ?? 'dockflow');
}

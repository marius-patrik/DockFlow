import type { Board } from '@dockflow/lib/pcb/board';
import { buildBoardScene } from '@dockflow/lib/pcb/view3d/build-board-scene';
import { hexToRgb } from '@dockflow/lib/pcb/view3d/hex-to-rgb';
import type { View3dOptions } from '@dockflow/lib/pcb/view3d/view3d-types';

/**
 * VRML97 export in KiCad's convention: millimetres, y-up
 * (board x -> x, board z -> y, board y -> -z). Model/enclosure meshes
 * export as IndexedFaceSet; boxes as Box geometry.
 */
export function exportVrml(board: Board, options: View3dOptions = {}): string {
  const scene = buildBoardScene(board, options);
  const lines = ['#VRML V2.0 utf8', '# Dockflow PCB 3D export (mm, KiCad convention)'];
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  for (const box of scene.boxes) {
    const [r, g, b] = hexToRgb(box.colour);
    const transparency = box.opacity !== undefined ? ` transparency ${f(1 - box.opacity)}` : '';
    const appearance = `appearance Appearance { material Material { diffuseColor ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}${transparency} } }`;
    if (box.mesh) {
      const points = box.mesh.vertices.map((v) => `${f(v[0])} ${f(v[2])} ${f(-v[1])}`).join(' ');
      const index = box.mesh.faces.map((face) => `${face[0]} ${face[2]} ${face[1]} -1`).join(' ');
      lines.push(
        `Shape { ${appearance} geometry IndexedFaceSet { coord Coordinate { point [ ${points} ] } coordIndex [ ${index} ] } } # ${box.reference ?? box.id}`,
      );
      continue;
    }
    const a = (box.angle * Math.PI) / 180;
    lines.push(
      `Transform { translation ${f(box.center[0])} ${f(box.center[2])} ${f(-box.center[1])}` +
        ` rotation 0 1 0 ${a} children [ Shape { ${appearance}` +
        ` geometry Box { size ${f(box.size[0])} ${f(box.size[2])} ${f(box.size[1])} } } ] } # ${box.reference ?? box.id}`,
    );
  }
  return lines.join('\n');
}

import type { Board } from '@dockflow/lib/pcb/board';
import { meshBounds } from '@dockflow/lib/pcb/mesh-bounds';
import type { ModelMesh, Vec3 } from '@dockflow/lib/pcb/model-mesh';
import { transformModelMesh } from '@dockflow/lib/pcb/transform-model-mesh';
import { boardOutline } from '@dockflow/lib/pcb/view3d/board-outline';
import { componentBox } from '@dockflow/lib/pcb/view3d/component-box';
import { rotate } from '@dockflow/lib/pcb/view3d/rotate';
import {
  type BoardScene,
  FINISH_COLOURS,
  MASK_COLOURS,
  type SceneBox,
  type View3dOptions,
} from '@dockflow/lib/pcb/view3d/view3d-types';

export function buildBoardScene(board: Board, options: View3dOptions = {}): BoardScene {
  const outline = boardOutline(board);
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const thickness = board.thickness > 0 ? board.thickness : 1.6;
  const maskColour = options.maskColour ?? MASK_COLOURS.green!;
  const finishColour = FINISH_COLOURS[options.finish ?? 'hasl'];
  const boxes: SceneBox[] = [];
  if (options.showBoard !== false)
    boxes.push({
      id: 'substrate',
      kind: 'substrate',
      center: [(minX + maxX) / 2, (minY + maxY) / 2, -thickness / 2],
      size: [maxX - minX, maxY - minY, thickness],
      angle: 0,
      colour: maskColour,
    });
  if (options.showCopper !== false) {
    for (const track of board.tracks) {
      const top = track.layer.startsWith('F.');
      const dx = track.end[0] - track.start[0];
      const dy = track.end[1] - track.start[1];
      boxes.push({
        id: `track:${track.uuid}`,
        kind: 'copper',
        center: [
          (track.start[0] + track.end[0]) / 2,
          (track.start[1] + track.end[1]) / 2,
          top ? 0.018 : -thickness - 0.018,
        ],
        size: [Math.hypot(dx, dy), track.width, 0.035],
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        colour: finishColour,
        layer: track.layer,
        side: top ? 'top' : 'bottom',
      });
    }
    for (const fp of board.footprints)
      for (const pad of fp.pads) {
        const [rx, ry] = rotate(pad.x, pad.y, fp.angle);
        const top = fp.layer.startsWith('F.');
        boxes.push({
          id: `pad:${fp.uuid}:${pad.number}`,
          kind: 'copper',
          center: [fp.x + rx, fp.y + ry, top ? 0.018 : -thickness - 0.018],
          size: [pad.width, pad.height, 0.035],
          angle: fp.angle,
          colour: finishColour,
          reference: fp.reference,
          side: top ? 'top' : 'bottom',
        });
      }
    for (const via of board.vias)
      boxes.push({
        id: `via:${via.uuid}`,
        kind: 'via',
        center: [via.x, via.y, -thickness / 2],
        size: [via.size, via.size, thickness + 0.07],
        angle: 0,
        colour: finishColour,
      });
  }
  if (options.showSilk !== false)
    for (const g of board.graphics.filter((g) => g.layer.endsWith('SilkS'))) {
      const top = g.layer.startsWith('F.');
      const dx = g.end[0] - g.start[0];
      const dy = g.end[1] - g.start[1];
      boxes.push({
        id: `silk:${g.uuid}`,
        kind: 'silk',
        center: [
          (g.start[0] + g.end[0]) / 2,
          (g.start[1] + g.end[1]) / 2,
          top ? 0.01 : -thickness - 0.01,
        ],
        size: [Math.max(0.1, Math.hypot(dx, dy)), Math.max(0.1, g.width), 0.02],
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
        colour: '#f5f5f4',
        layer: g.layer,
        side: top ? 'top' : 'bottom',
      });
    }
  if (options.showPaste !== false)
    for (const fp of board.footprints)
      for (const pad of fp.pads) {
        const pasteLayer = pad.layers.find((layer) => layer.endsWith('Paste'));
        if (!pasteLayer) continue;
        const [rx, ry] = rotate(pad.x, pad.y, fp.angle);
        const top = pasteLayer.startsWith('F.');
        boxes.push({
          id: `paste:${fp.uuid}:${pad.number}`,
          kind: 'paste',
          center: [fp.x + rx, fp.y + ry, top ? 0.06 : -thickness - 0.06],
          size: [pad.width * 0.9, pad.height * 0.9, 0.12],
          angle: fp.angle,
          colour: '#9ca3af',
          reference: fp.reference,
          layer: pasteLayer,
          side: top ? 'top' : 'bottom',
        });
      }
  if (options.showComponents !== false)
    for (const fp of board.footprints) {
      const meshes = options.modelMeshes?.[fp.reference];
      if (!meshes?.length || options.models?.[fp.reference]?.missing) {
        boxes.push(componentBox(fp, options, thickness));
        continue;
      }
      const model = options.models?.[fp.reference];
      const side = fp.layer.startsWith('B.') ? 'bottom' : 'top';
      const explode = (options.explode ?? 0) * 12;
      for (const [index, mesh] of meshes.entries()) {
        const adjusted = transformModelMesh(mesh, {
          ...(model?.scale ? { scale: model.scale } : {}),
          ...(model?.rotation ? { rotation: model.rotation } : {}),
          ...(model?.offset ? { offset: model.offset } : {}),
        });
        const placed: ModelMesh = {
          ...adjusted,
          vertices: adjusted.vertices.map((v) => {
            const [rx, ry] = rotate(v[0], -v[1], fp.angle);
            return [
              fp.x + rx,
              fp.y + ry,
              side === 'top' ? v[2] + explode : -thickness - v[2] - explode,
            ] as Vec3;
          }),
        };
        const bounds = meshBounds([placed])!;
        boxes.push({
          id: `model:${fp.uuid}:${index}`,
          kind: 'model',
          center: [
            (bounds.min[0] + bounds.max[0]) / 2,
            (bounds.min[1] + bounds.max[1]) / 2,
            (bounds.min[2] + bounds.max[2]) / 2,
          ],
          size: [
            bounds.max[0] - bounds.min[0],
            bounds.max[1] - bounds.min[1],
            bounds.max[2] - bounds.min[2],
          ],
          angle: 0,
          colour: placed.colour ?? '#26262b',
          reference: fp.reference,
          layer: fp.layer,
          side,
          mesh: placed,
          ...(placed.opacity !== undefined ? { opacity: placed.opacity } : {}),
        });
      }
    }
  if (options.enclosure?.meshes.length) {
    const offset = options.enclosure.offset ?? [0, 0, 0];
    const opacity = options.enclosure.opacity ?? 0.35;
    for (const [index, mesh] of options.enclosure.meshes.entries()) {
      const placed: ModelMesh = {
        ...mesh,
        opacity,
        vertices: mesh.vertices.map(
          (v) => [v[0] + offset[0], -v[1] + offset[1], v[2] + offset[2]] as Vec3,
        ),
      };
      const bounds = meshBounds([placed])!;
      boxes.push({
        id: `enclosure:${index}`,
        kind: 'enclosure',
        center: [
          (bounds.min[0] + bounds.max[0]) / 2,
          (bounds.min[1] + bounds.max[1]) / 2,
          (bounds.min[2] + bounds.max[2]) / 2,
        ],
        size: [
          bounds.max[0] - bounds.min[0],
          bounds.max[1] - bounds.min[1],
          bounds.max[2] - bounds.min[2],
        ],
        angle: 0,
        colour: placed.colour ?? '#64748b',
        mesh: placed,
        opacity,
      });
    }
  }
  let maxZ = 0;
  let minZ = -thickness;
  for (const box of boxes) {
    maxZ = Math.max(maxZ, box.center[2] + box.size[2] / 2);
    minZ = Math.min(minZ, box.center[2] - box.size[2] / 2);
  }
  return {
    boxes,
    outline,
    bounds: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
    thickness,
    maskColour,
    finishColour,
  };
}

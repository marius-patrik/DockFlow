import type { Zone } from '@dockflow/lib/pcb/board/board-types';
import { num } from '@dockflow/lib/pcb/board/num';
import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { newUuid } from '@dockflow/lib/pcb/schematic';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseZone(node: SList): Zone {
  const ptsOf = (parent: SList | undefined) => {
    const pts = parent ? childList(parent, 'pts') : undefined;
    return (pts ? childLists(pts, 'xy') : []).map(
      (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
    );
  };
  const layersNode = childList(node, 'layers');
  const layers = layersNode
    ? layersNode.items
        .slice(1)
        .map((n) => (n.kind === 'list' ? '' : n.value))
        .filter(Boolean)
    : [scalarAt(childList(node, 'layer') ?? node, 1) ?? 'F.Cu'];
  const connect = childList(node, 'connect_pads');
  const connectKind = connect ? scalarAt(connect, 1) : null;
  const fill = childList(node, 'fill');
  const keepout = childList(node, 'keepout');
  const notAllowed = (key: string) =>
    keepout ? scalarAt(childList(keepout, key) ?? keepout, 1) === 'not_allowed' : false;
  const islandMode = num(childList(fill ?? node, 'island_removal_mode'), 1);
  const smoothing = fill ? scalarAt(childList(fill, 'smoothing') ?? fill, 1) : null;
  const hatch = childList(node, 'hatch');
  const name = scalarAt(childList(node, 'name') ?? node, 1);
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    netId: num(childList(node, 'net'), 1),
    layer: layers[0] ?? 'F.Cu',
    layers,
    ...(name ? { name } : {}),
    priority: num(childList(node, 'priority'), 1),
    clearance: num(childList(connect ?? node, 'clearance'), 1) || 0.5,
    padConnection:
      connectKind === 'yes'
        ? 'solid'
        : connectKind === 'no'
          ? 'none'
          : connectKind === 'thru_hole_only'
            ? 'thru-hole-thermal'
            : 'thermal',
    ...(hatch
      ? {
          hatch: (['none', 'edge', 'full'].includes(scalarAt(hatch, 1) ?? '')
            ? scalarAt(hatch, 1)
            : 'edge') as Zone['hatch'],
          hatchPitch: num(hatch, 2) || 0.5,
        }
      : {}),
    minThickness: num(childList(node, 'min_thickness'), 1) || 0.25,
    filledAreasThickness: scalarAt(childList(node, 'filled_areas_thickness') ?? node, 1) === 'yes',
    fillEnabled: fill ? scalarAt(fill, 1) !== 'no' : true,
    fillMode:
      fill && scalarAt(childList(fill, 'mode') ?? fill, 1) === 'hatch' ? 'hatched' : 'solid',
    thermalGap: num(childList(fill ?? node, 'thermal_gap'), 1) || 0.5,
    thermalBridgeWidth: num(childList(fill ?? node, 'thermal_bridge_width'), 1) || 0.5,
    ...(childList(fill ?? node, 'hatch_thickness')
      ? { hatchThickness: num(childList(fill ?? node, 'hatch_thickness'), 1) }
      : {}),
    ...(childList(fill ?? node, 'hatch_gap')
      ? { hatchGap: num(childList(fill ?? node, 'hatch_gap'), 1) }
      : {}),
    ...(childList(fill ?? node, 'hatch_orientation')
      ? { hatchOrientation: num(childList(fill ?? node, 'hatch_orientation'), 1) }
      : {}),
    smoothing: smoothing === 'chamfer' || smoothing === 'fillet' ? smoothing : 'none',
    smoothingRadius: num(childList(fill ?? node, 'radius'), 1),
    islandRemoval: islandMode === 1 ? 'never' : islandMode === 2 ? 'below-area' : 'always',
    islandAreaMin: num(childList(fill ?? node, 'island_area_min'), 1),
    ...(keepout
      ? {
          keepout: {
            tracks: notAllowed('tracks'),
            vias: notAllowed('vias'),
            pads: notAllowed('pads'),
            copperPour: notAllowed('copperpour'),
            footprints: notAllowed('footprints'),
          },
        }
      : {}),
    polygon: ptsOf(childList(node, 'polygon')),
    ...(childLists(node, 'filled_polygon').length
      ? {
          filledPolygons: childLists(node, 'filled_polygon').map((filled) => ({
            layer: scalarAt(childList(filled, 'layer') ?? filled, 1) ?? layers[0] ?? 'F.Cu',
            polygon: ptsOf(filled),
          })),
        }
      : {}),
  };
}

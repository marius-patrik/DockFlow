import { atom } from '@dockflow/lib/pcb/atom';
import type { Board } from '@dockflow/lib/pcb/board/board-types';
import { f } from '@dockflow/lib/pcb/board/known-heads';
import { netName } from '@dockflow/lib/pcb/board/net-name';
import { serializeGraphic } from '@dockflow/lib/pcb/board/serialize-graphic';
import { headOf } from '@dockflow/lib/pcb/head-of';
import { list } from '@dockflow/lib/pcb/list';
import { newUuid } from '@dockflow/lib/pcb/schematic';
import { normalizePageSetup, pageSetupToSexpr } from '@dockflow/lib/pcb/schematic-graphics';
import { serializeSexpr } from '@dockflow/lib/pcb/serialize-sexpr';
import { str } from '@dockflow/lib/pcb/str';

export function serializeBoard(board: Board): string {
  const property = (key: string, value: string, layer: string, uuid?: string) =>
    list(
      atom('property'),
      str(key),
      str(value),
      list(atom('at'), atom(0), atom(0), atom(0)),
      list(atom('layer'), str(layer)),
      ...(uuid ? [list(atom('uuid'), str(uuid))] : []),
      list(
        atom('effects'),
        list(
          atom('font'),
          list(atom('size'), atom(1), atom(1)),
          list(atom('thickness'), atom('0.15')),
        ),
      ),
    );
  const root = list(
    atom('kicad_pcb'),
    list(atom('version'), atom(20240108)),
    list(atom('generator'), str('dockflow')),
    list(atom('generator_version'), str('9.0')),
    list(
      atom('general'),
      list(atom('thickness'), atom(f(board.thickness))),
      list(atom('legacy_teardrops'), atom('no')),
    ),
    ...pageSetupToSexpr(board.pageSetup ?? normalizePageSetup(undefined)).filter(
      (node) => headOf(node) === 'paper' || headOf(node) === 'title_block',
    ),
    list(
      atom('layers'),
      ...board.layers.map((layer) => list(atom(layer.id), str(layer.name), atom(layer.type))),
    ),
    list(
      atom('setup'),
      list(atom('pad_to_mask_clearance'), atom(0)),
      ...(board.origins
        ? [
            list(
              atom('aux_axis_origin'),
              atom(f(board.origins.board[0])),
              atom(f(board.origins.board[1])),
            ),
            list(
              atom('grid_origin'),
              atom(f(board.origins.drill[0])),
              atom(f(board.origins.drill[1])),
            ),
          ]
        : []),
      ...(board.setupPreserved ?? []),
    ),
    ...board.nets.map((net) => list(atom('net'), atom(net.id), str(net.name))),
    ...board.footprints.map((fp) =>
      list(
        atom('footprint'),
        str(fp.libId),
        ...(fp.locked ? [atom('locked')] : []),
        list(atom('layer'), str(fp.layer)),
        list(atom('uuid'), str(fp.uuid)),
        list(atom('at'), atom(f(fp.x)), atom(f(fp.y)), atom(f(fp.angle))),
        property(
          'Reference',
          fp.reference,
          fp.layer === 'B.Cu' ? 'B.SilkS' : 'F.SilkS',
          fp.propertyUuids?.Reference,
        ),
        property(
          'Value',
          fp.value,
          fp.layer === 'B.Cu' ? 'B.Fab' : 'F.Fab',
          fp.propertyUuids?.Value,
        ),
        ...(fp.symbolPath ? [list(atom('path'), str(fp.symbolPath))] : []),
        ...Object.entries(fp.fields ?? {}).map(([key, value]) =>
          property(key, value, fp.layer === 'B.Cu' ? 'B.Fab' : 'F.Fab', fp.propertyUuids?.[key]),
        ),
        list(
          atom('attr'),
          atom('smd'),
          ...(fp.dnp ? [atom('dnp')] : []),
          ...(fp.excludeFromBom ? [atom('exclude_from_bom')] : []),
          ...(fp.excludeFromPos ? [atom('exclude_from_pos_files')] : []),
          ...(fp.excludeFromSim ? [atom('exclude_from_sim')] : []),
          ...(fp.boardOnly ? [atom('board_only')] : []),
        ),
        ...fp.pads.map((pad) =>
          list(
            atom('pad'),
            str(pad.number),
            atom(pad.type),
            atom(pad.shape),
            list(atom('at'), atom(f(pad.x)), atom(f(pad.y))),
            list(atom('size'), atom(f(pad.width)), atom(f(pad.height))),
            ...(pad.drill ? [list(atom('drill'), atom(f(pad.drill)))] : []),
            list(atom('layers'), ...pad.layers.map((layer) => str(layer))),
            list(atom('net'), atom(pad.netId), str(netName(board, pad.netId))),
            list(atom('uuid'), str(pad.uuid ?? newUuid())),
          ),
        ),
      ),
    ),
    ...board.tracks.map((track) =>
      list(
        atom('segment'),
        ...(track.locked ? [atom('locked')] : []),
        list(atom('start'), atom(f(track.start[0])), atom(f(track.start[1]))),
        list(atom('end'), atom(f(track.end[0])), atom(f(track.end[1]))),
        list(atom('width'), atom(f(track.width))),
        list(atom('layer'), str(track.layer)),
        list(atom('net'), atom(track.netId)),
        list(atom('uuid'), str(track.uuid)),
      ),
    ),
    ...board.vias.map((via) =>
      list(
        atom('via'),
        ...(via.locked ? [atom('locked')] : []),
        list(atom('at'), atom(f(via.x)), atom(f(via.y))),
        list(atom('size'), atom(f(via.size))),
        list(atom('drill'), atom(f(via.drill))),
        list(atom('layers'), str(via.layers[0]), str(via.layers[1])),
        list(atom('net'), atom(via.netId)),
        list(atom('uuid'), str(via.uuid)),
      ),
    ),
    ...board.zones.map((zone) => {
      const zoneLayers = zone.layers?.length ? zone.layers : [zone.layer];
      const pts = (polygon: Array<[number, number]>) =>
        list(atom('pts'), ...polygon.map(([x, y]) => list(atom('xy'), atom(f(x)), atom(f(y)))));
      const connectKind =
        zone.padConnection === 'solid'
          ? 'yes'
          : zone.padConnection === 'none'
            ? 'no'
            : zone.padConnection === 'thru-hole-thermal'
              ? 'thru_hole_only'
              : null;
      return list(
        atom('zone'),
        list(atom('net'), atom(zone.netId)),
        list(atom('net_name'), str(netName(board, zone.netId))),
        ...(zoneLayers.length > 1
          ? [list(atom('layers'), ...zoneLayers.map((layer) => str(layer)))]
          : [list(atom('layer'), str(zoneLayers[0] ?? zone.layer))]),
        list(atom('uuid'), str(zone.uuid)),
        ...(zone.name ? [list(atom('name'), str(zone.name))] : []),
        list(atom('hatch'), atom(zone.hatch ?? 'edge'), atom(f(zone.hatchPitch ?? 0.5))),
        list(atom('priority'), atom(zone.priority)),
        list(
          atom('connect_pads'),
          ...(connectKind ? [atom(connectKind)] : []),
          list(atom('clearance'), atom(f(zone.clearance))),
        ),
        list(atom('min_thickness'), atom(f(zone.minThickness ?? 0.25))),
        list(atom('filled_areas_thickness'), atom(zone.filledAreasThickness ? 'yes' : 'no')),
        ...(zone.keepout
          ? [
              list(
                atom('keepout'),
                list(atom('tracks'), atom(zone.keepout.tracks ? 'not_allowed' : 'allowed')),
                list(atom('vias'), atom(zone.keepout.vias ? 'not_allowed' : 'allowed')),
                list(atom('pads'), atom(zone.keepout.pads ? 'not_allowed' : 'allowed')),
                list(atom('copperpour'), atom(zone.keepout.copperPour ? 'not_allowed' : 'allowed')),
                list(atom('footprints'), atom(zone.keepout.footprints ? 'not_allowed' : 'allowed')),
              ),
            ]
          : []),
        list(
          atom('fill'),
          atom(zone.fillEnabled === false ? 'no' : 'yes'),
          ...(zone.fillMode === 'hatched' ? [list(atom('mode'), atom('hatch'))] : []),
          list(atom('thermal_gap'), atom(f(zone.thermalGap ?? 0.5))),
          list(atom('thermal_bridge_width'), atom(f(zone.thermalBridgeWidth ?? 0.5))),
          ...(zone.smoothing && zone.smoothing !== 'none'
            ? [
                list(atom('smoothing'), atom(zone.smoothing)),
                list(atom('radius'), atom(f(zone.smoothingRadius ?? 0))),
              ]
            : []),
          list(
            atom('island_removal_mode'),
            atom(zone.islandRemoval === 'never' ? 1 : zone.islandRemoval === 'below-area' ? 2 : 0),
          ),
          list(atom('island_area_min'), atom(f(zone.islandAreaMin ?? 0))),
          ...(zone.fillMode === 'hatched'
            ? [
                list(atom('hatch_thickness'), atom(f(zone.hatchThickness ?? 0.5))),
                list(atom('hatch_gap'), atom(f(zone.hatchGap ?? 0.5))),
                list(atom('hatch_orientation'), atom(f(zone.hatchOrientation ?? 0))),
              ]
            : []),
        ),
        list(atom('polygon'), pts(zone.polygon)),
        ...(zone.filledPolygons ?? []).map((filled) =>
          list(atom('filled_polygon'), list(atom('layer'), str(filled.layer)), pts(filled.polygon)),
        ),
      );
    }),
    ...board.graphics.flatMap(serializeGraphic),
    ...(board.groups ?? []).map((group) =>
      list(
        atom('group'),
        str(group.name),
        list(atom('uuid'), str(group.uuid)),
        list(atom('members'), ...group.members.map((member) => str(member))),
      ),
    ),
    ...board.preserved,
    list(atom('embedded_fonts'), atom('no')),
  );
  return `${serializeSexpr(root)}\n`;
}

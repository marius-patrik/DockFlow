/**
 * PCB placement depth (slice 37, .agents/notes/requirements/kicad-placement-depth.md):
 * footprint properties/flags, update-from-library + change footprint,
 * item locks (tracks/vias/graphics), groups, ratsnest views and
 * courtyard halos. Pure functions over the board model; the panel
 * echoes locally and `kicad.placement.*` is authoritative for agents.
 * Locked items never move in group operations — they are reported.
 */
import { type Board, type BoardGroup, type FootprintInstance, type Pad, ratsnest } from './board';
import { footprintBounds, nextReference, normalizeAngle } from './placement';
import { newUuid } from './schematic';

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

function sourceFootprint(board: Board, uuid: string): FootprintInstance {
  const source = board.footprints.find((fp) => fp.uuid === uuid);
  if (!source) throw new Error('footprint not found');
  return source;
}

export interface FootprintPropertiesPatch {
  reference?: string | undefined;
  value?: string | undefined;
  /** Field upserts; a null value deletes the field. */
  fields?: Record<string, string | null> | undefined;
  dnp?: boolean | undefined;
  excludeFromBom?: boolean | undefined;
  excludeFromPos?: boolean | undefined;
  excludeFromSim?: boolean | undefined;
  boardOnly?: boolean | undefined;
}

/** Reference/value/custom fields + DNP/exclude flags (the Properties dialog). */
export function setFootprintProperties(
  board: Board,
  uuid: string,
  patch: FootprintPropertiesPatch,
): { board: Board; footprint: FootprintInstance } {
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  const reference = patch.reference?.trim();
  if (reference !== undefined) {
    if (!reference) throw new Error('reference must not be empty');
    if (board.footprints.some((fp) => fp.uuid !== uuid && fp.reference === reference))
      throw new Error(`reference ${reference} is already used`);
  }
  const fields = { ...(source.fields ?? {}) };
  for (const [key, value] of Object.entries(patch.fields ?? {})) {
    const name = key.trim();
    if (!name || name === 'Reference' || name === 'Value')
      throw new Error(`field name ${key} is reserved or empty`);
    if (value === null) delete fields[name];
    else fields[name] = value;
  }
  const flag = (value: boolean | undefined, current: boolean | undefined) =>
    value === undefined ? current : value || undefined;
  const footprint: FootprintInstance = {
    ...source,
    ...(reference === undefined ? {} : { reference }),
    ...(patch.value === undefined ? {} : { value: patch.value }),
    fields: Object.keys(fields).length ? fields : undefined,
    dnp: flag(patch.dnp, source.dnp),
    excludeFromBom: flag(patch.excludeFromBom, source.excludeFromBom),
    excludeFromPos: flag(patch.excludeFromPos, source.excludeFromPos),
    excludeFromSim: flag(patch.excludeFromSim, source.excludeFromSim),
    boardOnly: flag(patch.boardOnly, source.boardOnly),
  };
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (fp.uuid === uuid ? footprint : fp)),
    },
    footprint,
  };
}

export interface FootprintTemplateInput {
  libId: string;
  pads: Pad[];
  courtyardWidth: number;
  courtyardHeight: number;
}

export interface SwapReport {
  uuid: string;
  reference: string;
  fromLibId: string;
  toLibId: string;
  padsKept: number;
  padsAdded: string[];
  padsRemoved: string[];
  netsDropped: number[];
  skippedLocked: boolean;
}

function swapOne(
  fp: FootprintInstance,
  template: FootprintTemplateInput,
): { footprint: FootprintInstance; report: SwapReport } {
  const oldByNumber = new Map(fp.pads.map((pad) => [pad.number, pad]));
  const newNumbers = new Set(template.pads.map((pad) => pad.number));
  const pads = template.pads.map((pad) => {
    const old = oldByNumber.get(pad.number);
    return {
      ...pad,
      layers: [...pad.layers],
      netId: old?.netId ?? 0,
      ...(old?.uuid ? { uuid: old.uuid } : { uuid: newUuid() }),
    };
  });
  const removed = fp.pads.filter((pad) => !newNumbers.has(pad.number));
  return {
    footprint: {
      ...fp,
      libId: template.libId,
      pads,
      courtyardWidth: template.courtyardWidth,
      courtyardHeight: template.courtyardHeight,
    },
    report: {
      uuid: fp.uuid,
      reference: fp.reference,
      fromLibId: fp.libId,
      toLibId: template.libId,
      padsKept: pads.filter((pad) => oldByNumber.has(pad.number)).length,
      padsAdded: template.pads.filter((pad) => !oldByNumber.has(pad.number)).map((p) => p.number),
      padsRemoved: removed.map((pad) => pad.number),
      netsDropped: [...new Set(removed.map((pad) => pad.netId).filter(Boolean))],
      skippedLocked: false,
    },
  };
}

/**
 * Change one footprint to another library footprint, keeping position,
 * angle, side, reference, value, fields, flags and pad nets (by number).
 */
export function swapFootprint(
  board: Board,
  uuid: string,
  template: FootprintTemplateInput,
): { board: Board; report: SwapReport } {
  const source = sourceFootprint(board, uuid);
  if (source.locked) throw new Error(`${source.reference} is locked`);
  if (!template.libId.trim()) throw new Error('libId must not be empty');
  const { footprint, report } = swapOne(source, template);
  return {
    board: {
      ...board,
      footprints: board.footprints.map((fp) => (fp.uuid === uuid ? footprint : fp)),
    },
    report,
  };
}

/**
 * Update footprints from library templates (per footprint via `uuids`,
 * or every footprint whose libId has a template). Locked are skipped
 * and reported, never silently refreshed.
 */
export function updateFootprintsFromLibrary(
  board: Board,
  templates: FootprintTemplateInput[],
  uuids?: string[],
): { board: Board; reports: SwapReport[]; unmatched: string[] } {
  const byLibId = new Map(templates.map((template) => [template.libId, template]));
  const wanted = uuids ? new Set(uuids) : null;
  const reports: SwapReport[] = [];
  const unmatched: string[] = [];
  const footprints = board.footprints.map((fp) => {
    if (wanted && !wanted.has(fp.uuid)) return fp;
    const template = byLibId.get(fp.libId);
    if (!template) {
      if (wanted) unmatched.push(fp.uuid);
      return fp;
    }
    if (fp.locked) {
      reports.push({
        uuid: fp.uuid,
        reference: fp.reference,
        fromLibId: fp.libId,
        toLibId: template.libId,
        padsKept: 0,
        padsAdded: [],
        padsRemoved: [],
        netsDropped: [],
        skippedLocked: true,
      });
      return fp;
    }
    const swapped = swapOne(fp, template);
    reports.push(swapped.report);
    return swapped.footprint;
  });
  return { board: { ...board, footprints }, reports, unmatched };
}

export interface LockResult {
  board: Board;
  footprints: number;
  tracks: number;
  vias: number;
  graphics: number;
  unknown: string[];
}

/** Lock/unlock any board items by uuid (footprints, tracks, vias, graphics). */
export function setItemsLocked(board: Board, uuids: string[], locked: boolean): LockResult {
  const wanted = new Set(uuids);
  const apply = <T extends { uuid: string; locked?: boolean | undefined }>(items: T[]) => {
    let count = 0;
    const next = items.map((item) => {
      if (!wanted.has(item.uuid)) return item;
      count += 1;
      return { ...item, locked: locked || undefined };
    });
    return { next, count };
  };
  const footprints = apply(board.footprints);
  const tracks = apply(board.tracks);
  const vias = apply(board.vias);
  const graphics = apply(board.graphics);
  const known = new Set(
    [...board.footprints, ...board.tracks, ...board.vias, ...board.graphics].map(
      (item) => item.uuid,
    ),
  );
  return {
    board: {
      ...board,
      footprints: footprints.next,
      tracks: tracks.next,
      vias: vias.next,
      graphics: graphics.next,
    },
    footprints: footprints.count,
    tracks: tracks.count,
    vias: vias.count,
    graphics: graphics.count,
    unknown: uuids.filter((uuid) => !known.has(uuid)),
  };
}

// --- Groups -----------------------------------------------------------------

function itemUuids(board: Board): Set<string> {
  return new Set(
    [...board.footprints, ...board.tracks, ...board.vias, ...board.graphics, ...board.zones].map(
      (item) => item.uuid,
    ),
  );
}

function groupOf(board: Board, groupUuid: string): BoardGroup {
  const group = (board.groups ?? []).find((entry) => entry.uuid === groupUuid);
  if (!group) throw new Error('group not found');
  return group;
}

export function createGroup(
  board: Board,
  name: string,
  members: string[],
): { board: Board; group: BoardGroup } {
  const known = itemUuids(board);
  const unique = [...new Set(members)].filter((uuid) => known.has(uuid));
  if (unique.length === 0) throw new Error('group needs at least one known member');
  const group: BoardGroup = {
    uuid: newUuid(),
    name: name.trim() || `Group ${(board.groups ?? []).length + 1}`,
    members: unique,
  };
  return { board: { ...board, groups: [...(board.groups ?? []), group] }, group };
}

export function updateGroup(
  board: Board,
  groupUuid: string,
  patch: { name?: string | undefined; members?: string[] | undefined },
): { board: Board; group: BoardGroup } {
  const group = groupOf(board, groupUuid);
  const known = itemUuids(board);
  const next: BoardGroup = {
    ...group,
    ...(patch.name === undefined ? {} : { name: patch.name.trim() || group.name }),
    ...(patch.members === undefined
      ? {}
      : { members: [...new Set(patch.members)].filter((uuid) => known.has(uuid)) }),
  };
  return {
    board: {
      ...board,
      groups: (board.groups ?? []).map((entry) => (entry.uuid === groupUuid ? next : entry)),
    },
    group: next,
  };
}

export function deleteGroup(board: Board, groupUuid: string): { board: Board } {
  groupOf(board, groupUuid);
  return { board: { ...board, groups: (board.groups ?? []).filter((g) => g.uuid !== groupUuid) } };
}

export interface GroupTransformResult {
  board: Board;
  moved: string[];
  skippedLocked: string[];
  created: string[];
  group?: BoardGroup | undefined;
}

type Point = [number, number];

function transformBoardItems(
  board: Board,
  members: Set<string>,
  mapPoint: (point: Point) => Point,
  angleDelta: number,
): { board: Board; moved: string[]; skippedLocked: string[] } {
  const moved: string[] = [];
  const skippedLocked: string[] = [];
  const visit = (uuid: string, locked: boolean | undefined) => {
    if (!members.has(uuid)) return false;
    if (locked) {
      skippedLocked.push(uuid);
      return false;
    }
    moved.push(uuid);
    return true;
  };
  const footprints = board.footprints.map((fp) => {
    if (!visit(fp.uuid, fp.locked)) return fp;
    const [x, y] = mapPoint([fp.x, fp.y]);
    return { ...fp, x: round6(x), y: round6(y), angle: normalizeAngle(fp.angle + angleDelta) };
  });
  const tracks = board.tracks.map((track) =>
    visit(track.uuid, track.locked)
      ? { ...track, start: mapPoint(track.start), end: mapPoint(track.end) }
      : track,
  );
  const vias = board.vias.map((via) => {
    if (!visit(via.uuid, via.locked)) return via;
    const [x, y] = mapPoint([via.x, via.y]);
    return { ...via, x: round6(x), y: round6(y) };
  });
  const graphics = board.graphics.map((graphic) =>
    visit(graphic.uuid, graphic.locked)
      ? {
          ...graphic,
          start: mapPoint(graphic.start),
          end: mapPoint(graphic.end),
          ...(graphic.mid ? { mid: mapPoint(graphic.mid) } : {}),
          ...(graphic.polygon ? { polygon: graphic.polygon.map(mapPoint) } : {}),
          ...(angleDelta ? { angle: normalizeAngle((graphic.angle ?? 0) + angleDelta) } : {}),
        }
      : graphic,
  );
  const zones = board.zones.map((zone) =>
    visit(zone.uuid, undefined)
      ? {
          ...zone,
          polygon: zone.polygon.map(mapPoint),
          ...(zone.filledPolygons
            ? {
                filledPolygons: zone.filledPolygons.map((filled) => ({
                  ...filled,
                  polygon: filled.polygon.map(mapPoint),
                })),
              }
            : {}),
        }
      : zone,
  );
  return {
    board: { ...board, footprints, tracks, vias, graphics, zones },
    moved,
    skippedLocked,
  };
}

/** Move every unlocked group member by the same delta. */
export function moveGroup(
  board: Board,
  groupUuid: string,
  dx: number,
  dy: number,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const result = transformBoardItems(
    board,
    new Set(group.members),
    ([x, y]) => [round6(x + dx), round6(y + dy)],
    0,
  );
  return { ...result, created: [] };
}

/** Rotate group members about their centroid (or a given centre). */
export function rotateGroup(
  board: Board,
  groupUuid: string,
  degrees: number,
  centre?: Point,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const members = new Set(group.members);
  const points: Point[] = [
    ...board.footprints.filter((fp) => members.has(fp.uuid)).map((fp) => [fp.x, fp.y] as Point),
    ...board.vias.filter((via) => members.has(via.uuid)).map((via) => [via.x, via.y] as Point),
    ...board.tracks
      .filter((track) => members.has(track.uuid))
      .flatMap((track) => [track.start, track.end]),
  ];
  if (points.length === 0) throw new Error('group has no movable geometry');
  const [cx, cy] = centre ?? [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const result = transformBoardItems(
    board,
    members,
    ([x, y]) => [
      round6(cx + (x - cx) * cos - (y - cy) * sin),
      round6(cy + (x - cx) * sin + (y - cy) * cos),
    ],
    degrees,
  );
  return { ...result, created: [] };
}

/** Copy a group offset by dx/dy; footprints get next references, nets kept. */
export function copyGroup(
  board: Board,
  groupUuid: string,
  dx: number,
  dy: number,
): GroupTransformResult {
  const group = groupOf(board, groupUuid);
  const members = new Set(group.members);
  const created: string[] = [];
  const taken = new Set<string>();
  const idMap = new Map<string, string>();
  const mint = (uuid: string) => {
    const next = newUuid();
    idMap.set(uuid, next);
    created.push(next);
    return next;
  };
  const footprints = board.footprints
    .filter((fp) => members.has(fp.uuid))
    .map((fp) => {
      const reference = nextReference(board, fp.reference, taken);
      taken.add(reference);
      return {
        ...fp,
        uuid: mint(fp.uuid),
        reference,
        x: round6(fp.x + dx),
        y: round6(fp.y + dy),
        locked: undefined,
        pads: fp.pads.map((pad) => ({ ...pad, layers: [...pad.layers], uuid: newUuid() })),
        ...(fp.fields ? { fields: { ...fp.fields } } : {}),
      };
    });
  const tracks = board.tracks
    .filter((track) => members.has(track.uuid))
    .map((track) => ({
      ...track,
      uuid: mint(track.uuid),
      locked: undefined,
      start: [round6(track.start[0] + dx), round6(track.start[1] + dy)] as Point,
      end: [round6(track.end[0] + dx), round6(track.end[1] + dy)] as Point,
    }));
  const vias = board.vias
    .filter((via) => members.has(via.uuid))
    .map((via) => ({
      ...via,
      uuid: mint(via.uuid),
      locked: undefined,
      x: round6(via.x + dx),
      y: round6(via.y + dy),
    }));
  const graphics = board.graphics
    .filter((graphic) => members.has(graphic.uuid))
    .map((graphic) => ({
      ...graphic,
      uuid: mint(graphic.uuid),
      locked: undefined,
      start: [round6(graphic.start[0] + dx), round6(graphic.start[1] + dy)] as Point,
      end: [round6(graphic.end[0] + dx), round6(graphic.end[1] + dy)] as Point,
      ...(graphic.polygon
        ? {
            polygon: graphic.polygon.map(([x, y]) => [round6(x + dx), round6(y + dy)] as Point),
          }
        : {}),
    }));
  const copy: BoardGroup = {
    uuid: newUuid(),
    name: `${group.name} copy`,
    members: group.members
      .map((uuid) => idMap.get(uuid))
      .filter((uuid): uuid is string => Boolean(uuid)),
  };
  return {
    board: {
      ...board,
      footprints: [...board.footprints, ...footprints],
      tracks: [...board.tracks, ...tracks],
      vias: [...board.vias, ...vias],
      graphics: [...board.graphics, ...graphics],
      groups: [...(board.groups ?? []), copy],
    },
    moved: [],
    skippedLocked: [],
    created,
    group: copy,
  };
}

// --- Ratsnest views + courtyard halos ---------------------------------------

export interface RatsnestLine {
  netId: number;
  net: string;
  from: Point;
  to: Point;
  fromRef: string;
  toRef: string;
  netClass: string;
  colour: string | null;
  visible: boolean;
}

export interface RatsnestViewOptions {
  mode: 'all' | 'net' | 'footprint';
  netId?: number | undefined;
  footprintUuid?: string | undefined;
  /** Net-class lookup injected by caller (board-setup resolveNetClass). */
  netClassOf?:
    | ((net: string) => {
        name: string;
        colour?: string | undefined;
        visible?: boolean | undefined;
      })
    | undefined;
}

/** Ratsnest lines annotated with net-class colour/visibility, optionally local. */
export function ratsnestView(board: Board, options: RatsnestViewOptions): RatsnestLine[] {
  let lines = ratsnest(board);
  if (options.mode === 'net') lines = lines.filter((line) => line.netId === options.netId);
  if (options.mode === 'footprint') {
    const fp = sourceFootprint(board, options.footprintUuid ?? '');
    const prefix = `${fp.reference}.`;
    lines = lines.filter(
      (line) => line.fromRef.startsWith(prefix) || line.toRef.startsWith(prefix),
    );
  }
  return lines.map((line) => {
    const netClass = options.netClassOf?.(line.net);
    return {
      ...line,
      netClass: netClass?.name ?? 'Default',
      colour:
        netClass?.colour && /^#[0-9a-f]{6}$/i.test(netClass.colour)
          ? netClass.colour.toLowerCase()
          : null,
      visible: netClass?.visible !== false,
    };
  });
}

export interface CourtyardHalo {
  uuid: string;
  reference: string;
  layer: string;
  courtyard: { left: number; right: number; top: number; bottom: number };
  halo: { left: number; right: number; top: number; bottom: number };
}

export interface CourtyardHaloReport {
  clearance: number;
  halos: CourtyardHalo[];
  courtyardOverlaps: Array<[string, string]>;
  haloOverlaps: Array<[string, string]>;
}

const rectsOverlap = (a: CourtyardHalo['courtyard'], b: CourtyardHalo['courtyard']) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Courtyard rects + clearance halos and their same-side overlap pairs. */
export function courtyardHalos(board: Board, clearance: number): CourtyardHaloReport {
  if (!(clearance >= 0)) throw new Error('clearance must not be negative');
  const halos = board.footprints.map((fp) => {
    const box = footprintBounds(fp);
    const courtyard = { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
    return {
      uuid: fp.uuid,
      reference: fp.reference,
      layer: fp.layer,
      courtyard,
      halo: {
        left: round6(courtyard.left - clearance),
        right: round6(courtyard.right + clearance),
        top: round6(courtyard.top - clearance),
        bottom: round6(courtyard.bottom + clearance),
      },
    };
  });
  const courtyardOverlaps: Array<[string, string]> = [];
  const haloOverlaps: Array<[string, string]> = [];
  for (let i = 0; i < halos.length; i++) {
    for (let j = i + 1; j < halos.length; j++) {
      const a = halos[i] as CourtyardHalo;
      const b = halos[j] as CourtyardHalo;
      if (a.layer !== b.layer) continue;
      if (rectsOverlap(a.courtyard, b.courtyard))
        courtyardOverlaps.push([a.reference, b.reference]);
      else if (rectsOverlap(a.halo, b.courtyard) || rectsOverlap(b.halo, a.courtyard))
        haloOverlaps.push([a.reference, b.reference]);
    }
  }
  return { clearance, halos, courtyardOverlaps, haloOverlaps };
}

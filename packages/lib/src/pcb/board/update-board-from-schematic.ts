import type { Board } from '@dockflow/lib/pcb/board/board-types';
import { instantiateFootprint } from '@dockflow/lib/pcb/board/instantiate-footprint';
import { netIdFor } from '@dockflow/lib/pcb/board/net-id-for';
import { compileNets, type Schematic } from '@dockflow/lib/pcb/schematic';

/** Forward annotation: schematic → board, preserving placement + routing. */
export function updateBoardFromSchematic(
  board: Board,
  schematic: Schematic,
): {
  board: Board;
  added: string[];
  removed: string[];
  changed: string[];
} {
  const next: Board = structuredClone(board);
  next.preserved = board.preserved;
  const nets = compileNets(schematic);
  const padNet = new Map<string, string>();
  for (const net of nets) {
    for (const pin of net.pins) padNet.set(`${pin.reference}.${pin.pin}`, net.name);
  }
  const seenRefs = new Set<string>();
  const wanted = schematic.symbols.filter((s) => {
    if (!s.footprint || s.reference.startsWith('#') || s.onBoard === false) return false;
    if (seenRefs.has(s.reference)) return false;
    seenRefs.add(s.reference);
    return true;
  });
  const added: string[] = [];
  const changed: string[] = [];
  const kept = new Set<string>();
  let slot = next.footprints.length;
  for (const symbol of wanted) {
    let footprint = next.footprints.find((fp) => fp.reference === symbol.reference);
    if (!footprint) {
      const column = slot % 8;
      const row = Math.floor(slot / 8);
      slot++;
      footprint = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        20 + column * 12,
        20 + row * 12,
      );
      next.footprints.push(footprint);
      added.push(symbol.reference);
    } else if (footprint.value !== symbol.value || footprint.libId !== symbol.footprint) {
      const fresh = instantiateFootprint(
        symbol.footprint,
        symbol.reference,
        symbol.value,
        footprint.x,
        footprint.y,
      );
      footprint.libId = fresh.libId;
      footprint.value = symbol.value;
      footprint.pads = fresh.pads;
      footprint.courtyardWidth = fresh.courtyardWidth;
      footprint.courtyardHeight = fresh.courtyardHeight;
      changed.push(symbol.reference);
    }
    footprint.symbolPath = `/${symbol.uuid}`;
    kept.add(footprint.uuid);
    for (const pad of footprint.pads) {
      const name = padNet.get(`${symbol.reference}.${pad.number}`);
      pad.netId = name ? netIdFor(next, name) : 0;
    }
  }
  const removed = next.footprints.filter((fp) => !kept.has(fp.uuid)).map((fp) => fp.reference);
  next.footprints = next.footprints.filter((fp) => kept.has(fp.uuid));
  return { board: next, added, removed, changed };
}

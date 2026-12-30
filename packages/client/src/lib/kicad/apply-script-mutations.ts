import type { Board } from './board';
import { newUuid } from './schematic';
import type { MutationResult, ScriptMutation } from './scripting';

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

/** Apply validated script mutations to a board copy. */
export function applyScriptMutations(board: Board, mutations: ScriptMutation[]): MutationResult {
  const next: Board = structuredClone(board);
  const warnings: string[] = [];
  let applied = 0;
  const find = (reference: string) => next.footprints.find((fp) => fp.reference === reference);
  const netIdFor = (name: string) => {
    const existing = next.nets.find((net) => net.name === name);
    if (existing) return existing.id;
    const id = Math.max(0, ...next.nets.map((net) => net.id)) + 1;
    next.nets.push({ id, name });
    return id;
  };
  for (const mutation of mutations.slice(0, 10000)) {
    switch (mutation.kind) {
      case 'addTrack':
        next.tracks.push({
          uuid: newUuid(),
          start: [finite(mutation.start[0], 0), finite(mutation.start[1], 0)],
          end: [finite(mutation.end[0], 0), finite(mutation.end[1], 0)],
          width: Math.max(0.01, finite(mutation.width, 0.25)),
          layer: mutation.layer || 'F.Cu',
          netId: netIdFor(mutation.net),
        });
        applied++;
        break;
      case 'addVia':
        next.vias.push({
          uuid: newUuid(),
          x: finite(mutation.at[0], 0),
          y: finite(mutation.at[1], 0),
          size: Math.max(0.1, finite(mutation.size, 0.8)),
          drill: Math.max(0.05, finite(mutation.drill, 0.4)),
          layers: ['F.Cu', 'B.Cu'],
          netId: netIdFor(mutation.net),
        });
        applied++;
        break;
      case 'deleteTrack':
        if (next.tracks[mutation.index]) {
          next.tracks.splice(mutation.index, 1);
          applied++;
        } else warnings.push(`deleteTrack: no track at index ${mutation.index}`);
        break;
      case 'setDesignRule':
        next.setup[mutation.field] = Math.max(0, finite(mutation.value, 0));
        applied++;
        break;
      default: {
        const fp = find(mutation.reference);
        if (!fp) {
          warnings.push(`${mutation.kind}: no footprint ${mutation.reference}`);
          break;
        }
        if (mutation.kind === 'moveFootprint') {
          const dx = finite(mutation.x, fp.x) - fp.x;
          const dy = finite(mutation.y, fp.y) - fp.y;
          fp.x += dx;
          fp.y += dy;
          for (const pad of fp.pads) {
            pad.x += dx;
            pad.y += dy;
          }
        } else if (mutation.kind === 'rotateFootprint')
          fp.angle = ((finite(mutation.angle, 0) % 360) + 360) % 360;
        else if (mutation.kind === 'flipFootprint') fp.layer = mutation.layer;
        else if (mutation.kind === 'setReference') fp.reference = mutation.next;
        else if (mutation.kind === 'setValue') fp.value = mutation.value;
        else if (mutation.kind === 'setLocked') fp.locked = mutation.locked;
        else if (mutation.kind === 'deleteFootprint')
          next.footprints = next.footprints.filter((item) => item !== fp);
        applied++;
      }
    }
  }
  return { board: next, applied, warnings };
}

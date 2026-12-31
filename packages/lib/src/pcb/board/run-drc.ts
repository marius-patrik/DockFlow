import type {
  Board,
  DrcMarker,
  FootprintInstance,
  Track,
} from '@dockflow/lib/pcb/board/board-types';
import { netName } from '@dockflow/lib/pcb/board/net-name';
import { padLayer } from '@dockflow/lib/pcb/board/pad-layer';
import { padPosition } from '@dockflow/lib/pcb/board/pad-position';
import { pointSegmentDistance } from '@dockflow/lib/pcb/board/point-segment-distance';
import { ratsnest } from '@dockflow/lib/pcb/board/ratsnest';
import { segmentDistance } from '@dockflow/lib/pcb/board/segment-distance';

export function runDrc(board: Board): DrcMarker[] {
  const markers: DrcMarker[] = [];
  const { clearance } = board.setup;
  for (const line of ratsnest(board)) {
    markers.push({
      severity: 'error',
      rule: 'unconnected',
      net: line.net,
      x: line.from[0],
      y: line.from[1],
      message: `Unconnected: ${line.fromRef} ↔ ${line.toRef} (${line.net})`,
    });
  }
  for (let i = 0; i < board.tracks.length; i++) {
    const a = board.tracks[i] as Track;
    if (a.width < 0.1)
      markers.push({
        severity: 'warning',
        rule: 'track_width',
        x: a.start[0],
        y: a.start[1],
        message: `Track width ${a.width}mm below 0.1mm minimum (${netName(board, a.netId)})`,
      });
    for (let j = i + 1; j < board.tracks.length; j++) {
      const b = board.tracks[j] as Track;
      if (a.layer !== b.layer || a.netId === b.netId) continue;
      const gap = segmentDistance(a, b) - (a.width + b.width) / 2;
      if (gap < clearance) {
        markers.push({
          severity: 'error',
          rule: gap < 0 ? 'shorting' : 'clearance',
          x: a.start[0],
          y: a.start[1],
          message: `${gap < 0 ? 'Short' : `Clearance ${gap.toFixed(2)}mm < ${clearance}mm`} between ${netName(board, a.netId)} and ${netName(board, b.netId)} on ${a.layer}`,
        });
      }
    }
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        if (!pad.netId || pad.netId === a.netId || padLayer(fp, pad) !== a.layer) continue;
        const [x, y] = padPosition(fp, pad);
        const gap =
          pointSegmentDistance(x, y, a.start, a.end) -
          a.width / 2 -
          Math.max(pad.width, pad.height) / 2;
        if (gap < clearance) {
          markers.push({
            severity: 'error',
            rule: gap < 0 ? 'shorting' : 'clearance',
            x,
            y,
            message: `${gap < 0 ? 'Short' : 'Clearance violation'}: track ${netName(board, a.netId)} to pad ${fp.reference}.${pad.number} (${netName(board, pad.netId)})`,
          });
        }
      }
    }
  }
  for (const via of board.vias) {
    if (via.drill >= via.size)
      markers.push({
        severity: 'error',
        rule: 'via_drill',
        x: via.x,
        y: via.y,
        message: `Via drill ${via.drill}mm ≥ size ${via.size}mm`,
      });
    if ((via.size - via.drill) / 2 < 0.1)
      markers.push({
        severity: 'warning',
        rule: 'annular_ring',
        x: via.x,
        y: via.y,
        message: `Via annular ring below 0.1mm at ${via.x},${via.y}`,
      });
  }
  for (let i = 0; i < board.footprints.length; i++) {
    for (let j = i + 1; j < board.footprints.length; j++) {
      const a = board.footprints[i] as FootprintInstance;
      const b = board.footprints[j] as FootprintInstance;
      if (a.layer !== b.layer) continue;
      if (
        Math.abs(a.x - b.x) < (a.courtyardWidth + b.courtyardWidth) / 2 &&
        Math.abs(a.y - b.y) < (a.courtyardHeight + b.courtyardHeight) / 2
      ) {
        markers.push({
          severity: 'warning',
          rule: 'courtyard_overlap',
          x: a.x,
          y: a.y,
          message: `Courtyards overlap: ${a.reference} / ${b.reference}`,
        });
      }
    }
  }
  const outline = board.graphics.filter((g) => g.layer === 'Edge.Cuts');
  if (board.footprints.length > 0 && outline.length === 0) {
    markers.push({
      severity: 'warning',
      rule: 'missing_outline',
      message: 'No board outline on Edge.Cuts',
    });
  }
  return markers;
}

import { useEffect } from 'react';
import type { BoardEditorState } from '@/components/kicad/use-board-editor-state';
import { padLayer, padPosition } from '@/lib/kicad/board';
import { magneticSnap, normalizeGrid } from '@/lib/kicad/board-appearance';
import { expandGraphicForPlot, originMarkers } from '@/lib/kicad/board-graphics';
import { resolveNetClass } from '@/lib/kicad/board-setup';
import { courtyardHalos, ratsnestView } from '@/lib/kicad/placement-depth';
import { routePath, trackAtPoint, viaAtPoint } from '@/lib/kicad/routing';
import { newUuid } from '@/lib/kicad/schematic';
import { hatchLines, isKeepoutZone, normalizeZoneSettings, zoneLayers } from '@/lib/kicad/zones';
import { padLayer, padPosition } from '../../functions/board';
import { magneticSnap, normalizeGrid } from '../../functions/board-appearance';
import { expandGraphicForPlot, originMarkers } from '../../functions/board-graphics';
import { resolveNetClass } from '../../functions/board-setup';
import { courtyardHalos, ratsnestView } from '../../functions/placement-depth';
import { routePath } from '../../functions/routing';
import { newUuid } from '../../functions/schematic';
import {
  hatchLines,
  isKeepoutZone,
  normalizeZoneSettings,
  zoneLayers,
} from '../../functions/zones';
import type { BoardEditorState } from './use-board-editor-state';

export function useBoardEditorCanvas(state: BoardEditorState) {
  const {
    board,
    preferences,
    boardTheme,
    grid,
    snap,
    activeLayer,
    selected,
    selectedSet,
    highlightNet,
    routeStart,
    routeNet,
    cornerMode,
    zonePoints,
    setZonePoints,
    cursor,
    view,
    canvasRef,
    imageCacheRef,
    imageTick,
    setImageTick,
    setup,
    showHalos,
    nest,
    drc,
    visible,
    displayColours,
    patch,
  } = state;
  useEffect(() => {
    void [nest, imageTick]; // trigger only: imageTick redraws when a reference image finishes loading
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = parent.clientWidth * ratio;
    canvas.height = parent.clientHeight * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const pxX = (x: number) => view.x + x * view.scale;
    const pxY = (y: number) => view.y + y * view.scale;
    ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = boardTheme.background;
    ctx.fillRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = boardTheme.grid;
    for (let gx = 0; gx <= 160; gx += grid * 10)
      for (let gy = 0; gy <= 120; gy += grid * 10) ctx.fillRect(pxX(gx), pxY(gy), 1, 1);
    const dim = (netId: number) => highlightNet !== null && highlightNet !== netId;
    // Zones: computed fill rings (even-odd), hatched lines, keepout hatch
    for (const zone of board.zones) {
      const settings = normalizeZoneSettings(zone);
      for (const layer of zoneLayers(zone)) {
        if (!visible(layer) || zone.polygon.length < 3) continue;
        const colour = displayColours[layer] ?? '#888';
        const filled = (zone.filledPolygons ?? []).filter((entry) => entry.layer === layer);
        const trace = (polygon: Array<[number, number]>) => {
          polygon.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(pxX(x), pxY(y));
            else ctx.lineTo(pxX(x), pxY(y));
          });
          ctx.closePath();
        };
        if (isKeepoutZone(zone)) {
          ctx.beginPath();
          trace(zone.polygon);
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = colour;
          ctx.setLineDash([6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (const [a, b] of hatchLines([zone.polygon], 2, 45)) {
            ctx.moveTo(pxX(a[0]), pxY(a[1]));
            ctx.lineTo(pxX(b[0]), pxY(b[1]));
          }
          ctx.globalAlpha = 0.35;
          ctx.stroke();
          ctx.globalAlpha = 1;
          continue;
        }
        if (filled.length) {
          if (settings.fillMode === 'hatched') {
            ctx.strokeStyle = colour;
            ctx.globalAlpha = dim(zone.netId) ? 0.1 : 0.75;
            ctx.lineWidth = Math.max(1, settings.hatchThickness * view.scale);
            ctx.beginPath();
            for (const [a, b] of hatchLines(
              filled.map((entry) => entry.polygon),
              settings.hatchThickness + settings.hatchGap,
              settings.hatchOrientation,
            )) {
              ctx.moveTo(pxX(a[0]), pxY(a[1]));
              ctx.lineTo(pxX(b[0]), pxY(b[1]));
            }
            ctx.stroke();
          } else {
            ctx.beginPath();
            for (const entry of filled) trace(entry.polygon);
            ctx.globalAlpha = dim(zone.netId) ? 0.05 : 0.45;
            ctx.fillStyle = colour;
            ctx.fill('evenodd');
          }
          ctx.globalAlpha = 1;
        } else {
          ctx.beginPath();
          trace(zone.polygon);
          ctx.globalAlpha = dim(zone.netId) ? 0.05 : 0.18;
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        trace(zone.polygon);
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    // Graphics + outline (slice 25: arcs/textboxes/dimensions/barcodes/
    // tables expand to primitives; reference images draw as guides)
    for (const source of board.graphics) {
      if (!visible(source.layer)) continue;
      if (source.kind === 'image' && source.image?.dataUrl) {
        let img = imageCacheRef.current.get(source.uuid);
        if (!img) {
          img = new Image();
          img.onload = () => setImageTick((tick) => tick + 1);
          img.src = source.image.dataUrl;
          imageCacheRef.current.set(source.uuid, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          ctx.globalAlpha = source.image.opacity;
          ctx.drawImage(
            img,
            pxX(source.start[0]),
            pxY(source.start[1]),
            (source.end[0] - source.start[0]) * view.scale,
            (source.end[1] - source.start[1]) * view.scale,
          );
          ctx.globalAlpha = 1;
        }
        continue;
      }
      for (const graphic of expandGraphicForPlot(source)) {
        ctx.strokeStyle = displayColours[graphic.layer] ?? '#aaa';
        ctx.lineWidth = Math.max(1, graphic.width * view.scale);
        ctx.setLineDash(
          graphic.strokeType === 'dash'
            ? [6, 4]
            : graphic.strokeType === 'dot'
              ? [2, 3]
              : graphic.strokeType?.startsWith('dash_dot')
                ? [8, 3, 2, 3]
                : [],
        );
        ctx.beginPath();
        if (graphic.kind === 'polygon' && graphic.polygon?.length) {
          graphic.polygon.forEach(([x, y], i) => {
            if (i === 0) ctx.moveTo(pxX(x), pxY(y));
            else ctx.lineTo(pxX(x), pxY(y));
          });
          ctx.closePath();
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.globalAlpha = 0.85;
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        } else if (graphic.kind === 'rect') {
          ctx.rect(
            pxX(graphic.start[0]),
            pxY(graphic.start[1]),
            (graphic.end[0] - graphic.start[0]) * view.scale,
            (graphic.end[1] - graphic.start[1]) * view.scale,
          );
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.fill();
          }
        } else if (graphic.kind === 'circle') {
          const radius = Math.hypot(
            graphic.end[0] - graphic.start[0],
            graphic.end[1] - graphic.start[1],
          );
          ctx.arc(
            pxX(graphic.start[0]),
            pxY(graphic.start[1]),
            radius * view.scale,
            0,
            Math.PI * 2,
          );
          if (graphic.filled) {
            ctx.fillStyle = ctx.strokeStyle;
            ctx.fill();
          }
        } else if (graphic.kind === 'text') {
          ctx.save();
          ctx.translate(pxX(graphic.start[0]), pxY(graphic.start[1]));
          ctx.rotate(((graphic.angle ?? 0) * Math.PI) / 180);
          if (graphic.mirrored) ctx.scale(-1, 1);
          ctx.fillStyle = ctx.strokeStyle;
          ctx.textAlign = graphic.justify ?? 'left';
          ctx.font = `${graphic.italic ? 'italic ' : ''}${graphic.bold ? 'bold ' : ''}${Math.max(8, (graphic.fontSize ?? 1) * view.scale)}px ${preferences.textFont}`;
          ctx.fillText(graphic.text ?? '', 0, 0);
          ctx.restore();
          ctx.setLineDash([]);
          continue;
        } else {
          ctx.moveTo(pxX(graphic.start[0]), pxY(graphic.start[1]));
          ctx.lineTo(pxX(graphic.end[0]), pxY(graphic.end[1]));
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Origin markers (board + drill/place)
    if (board.origins) {
      const markers = originMarkers(board);
      for (const [marker, colour] of [
        [markers.board, '#f2c14e'],
        [markers.drill, '#4dd1a5'],
      ] as const) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [a, b] of marker.lines) {
          ctx.moveTo(pxX(a[0]), pxY(a[1]));
          ctx.lineTo(pxX(b[0]), pxY(b[1]));
        }
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(
          pxX(marker.centre[0]),
          pxY(marker.centre[1]),
          marker.radius * view.scale,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }
    // Tracks
    ctx.lineCap = 'round';
    for (const track of board.tracks) {
      if (!visible(track.layer)) continue;
      ctx.globalAlpha = dim(track.netId) ? 0.2 : 1;
      ctx.strokeStyle =
        track.uuid === selected || selectedSet.includes(track.uuid)
          ? boardTheme.selection
          : (displayColours[track.layer] ?? '#c83434');
      ctx.lineWidth = Math.max(1.5, track.width * view.scale);
      ctx.beginPath();
      ctx.moveTo(pxX(track.start[0]), pxY(track.start[1]));
      ctx.lineTo(pxX(track.end[0]), pxY(track.end[1]));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Ratsnest (net-class colour/visibility, slice 37)
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    for (const line of ratsnestView(board, {
      mode: 'all',
      netClassOf: (net) => resolveNetClass(setup, net),
    })) {
      if (!line.visible || dim(line.netId)) continue;
      ctx.strokeStyle = line.colour ?? boardTheme.ratsnest;
      ctx.beginPath();
      ctx.moveTo(pxX(line.from[0]), pxY(line.from[1]));
      ctx.lineTo(pxX(line.to[0]), pxY(line.to[1]));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Courtyard clearance halos (slice 37)
    if (showHalos) {
      ctx.setLineDash([2, 2]);
      for (const halo of courtyardHalos(board, setup.constraints.minClearance).halos) {
        if (!visible(halo.layer)) continue;
        ctx.strokeStyle = displayColours[halo.layer === 'B.Cu' ? 'B.CrtYd' : 'F.CrtYd'] ?? '#888';
        ctx.lineWidth = 1;
        ctx.strokeRect(
          pxX(halo.halo.left),
          pxY(halo.halo.top),
          (halo.halo.right - halo.halo.left) * view.scale,
          (halo.halo.bottom - halo.halo.top) * view.scale,
        );
      }
      ctx.setLineDash([]);
    }
    // Footprints: courtyard, pads, reference
    for (const fp of board.footprints) {
      if (!visible(fp.layer)) continue;
      const isSelected = fp.uuid === selected || selectedSet.includes(fp.uuid);
      ctx.save();
      ctx.translate(pxX(fp.x), pxY(fp.y));
      ctx.rotate((fp.angle * Math.PI) / 180);
      if (fp.layer === 'B.Cu') ctx.scale(-1, 1);
      ctx.strokeStyle = isSelected
        ? boardTheme.selection
        : (displayColours[fp.layer === 'B.Cu' ? 'B.CrtYd' : 'F.CrtYd'] ?? '#888');
      ctx.lineWidth = isSelected ? 2 * preferences.selectionWidth : 1;
      ctx.strokeRect(
        (-fp.courtyardWidth / 2) * view.scale,
        (-fp.courtyardHeight / 2) * view.scale,
        fp.courtyardWidth * view.scale,
        fp.courtyardHeight * view.scale,
      );
      for (const pad of fp.pads) {
        ctx.globalAlpha = dim(pad.netId) ? 0.25 : 1;
        ctx.fillStyle = displayColours[padLayer(fp, pad)] ?? '#c83434';
        const w = pad.width * view.scale;
        const h = pad.height * view.scale;
        if (pad.shape === 'circle' || pad.shape === 'oval') {
          ctx.beginPath();
          ctx.ellipse(pad.x * view.scale, pad.y * view.scale, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillRect(pad.x * view.scale - w / 2, pad.y * view.scale - h / 2, w, h);
        if (pad.drill) {
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.arc(
            pad.x * view.scale,
            pad.y * view.scale,
            (pad.drill / 2) * view.scale,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = boardTheme.text;
      ctx.font = `${Math.round(11 * preferences.fontScale)}px ${preferences.textFont}`;
      ctx.fillText(
        fp.reference,
        pxX(fp.x) - 8,
        pxY(fp.y) - (fp.courtyardHeight / 2) * view.scale - 3,
      );
    }
    // Vias
    for (const via of board.vias) {
      ctx.globalAlpha = dim(via.netId) ? 0.25 : 1;
      ctx.fillStyle =
        via.uuid === selected || selectedSet.includes(via.uuid) ? boardTheme.selection : '#d8b13a';
      ctx.beginPath();
      ctx.arc(pxX(via.x), pxY(via.y), Math.max(2, (via.size / 2) * view.scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(pxX(via.x), pxY(via.y), Math.max(1, (via.drill / 2) * view.scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // In-progress route / zone
    if (routeStart) {
      ctx.strokeStyle = '#ffd24d';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      routePath(routeStart, cursor, cornerMode, false).forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(pxX(x), pxY(y));
        else ctx.lineTo(pxX(x), pxY(y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (zonePoints.length > 0) {
      ctx.strokeStyle = '#ffd24d';
      ctx.beginPath();
      [...zonePoints, cursor].forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(pxX(x), pxY(y));
        else ctx.lineTo(pxX(x), pxY(y));
      });
      ctx.stroke();
    }
    // DRC markers
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 1.5;
    for (const marker of drc) {
      if (marker.x === undefined || marker.y === undefined) continue;
      ctx.beginPath();
      ctx.moveTo(pxX(marker.x) - 5, pxY(marker.y) - 5);
      ctx.lineTo(pxX(marker.x) + 5, pxY(marker.y) + 5);
      ctx.moveTo(pxX(marker.x) + 5, pxY(marker.y) - 5);
      ctx.lineTo(pxX(marker.x) - 5, pxY(marker.y) + 5);
      ctx.stroke();
    }
  }, [
    board,
    view,
    selected,
    selectedSet,
    highlightNet,
    nest,
    drc,
    routeStart,
    zonePoints,
    cursor,
    visible,
    boardTheme,
    displayColours,
    grid,
    preferences.fontScale,
    preferences.selectionWidth,
    preferences.textFont,
    cornerMode,
    imageTick,
    setup,
    showHalos,
    canvasRef,
    imageCacheRef,
    setImageTick,
  ]);

  const toBoard = (event: React.PointerEvent): [number, number] => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const raw: [number, number] = [
      (event.clientX - rect.left - view.x) / view.scale,
      (event.clientY - rect.top - view.y) / view.scale,
    ];
    if (!preferences.snapToGrid) return raw;
    const snapped = magneticSnap(
      board,
      { ...setup, grid: normalizeGrid(setup.grid) },
      raw,
      8 / view.scale,
    );
    return snapped.kind === 'grid' ? [snap(raw[0]), snap(raw[1])] : snapped.point;
  };

  const padAt = (x: number, y: number) => {
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        const [px, py] = padPosition(fp, pad);
        if (Math.hypot(px - x, py - y) <= Math.max(pad.width, pad.height) / 2 + 0.3) {
          return { fp, pad, x: px, y: py };
        }
      }
    }
    return null;
  };
  const footprintAt = (x: number, y: number) =>
    [...board.footprints]
      .reverse()
      .find(
        (fp) =>
          Math.abs(fp.x - x) <= fp.courtyardWidth / 2 + 0.5 &&
          Math.abs(fp.y - y) <= fp.courtyardHeight / 2 + 0.5,
      );

  // Track/via canvas picking (row 34): ~6px pick tolerance, active layer
  // preferred, hidden layers excluded.
  const visibleLayers = () =>
    new Set(
      [...board.tracks.map((t) => t.layer), ...board.vias.flatMap((v) => v.layers)].filter(
        (layer) => visible(layer),
      ),
    );
  const trackAt = (x: number, y: number) =>
    trackAtPoint(board, [x, y], {
      toleranceMm: 6 / view.scale,
      preferredLayer: activeLayer,
      visibleLayers: visibleLayers(),
    });
  const viaAt = (x: number, y: number) =>
    viaAtPoint(board, [x, y], { toleranceMm: 6 / view.scale, visibleLayers: visibleLayers() });

  const finishZone = () => {
    if (zonePoints.length < 3) return;
    const netId = highlightNet ?? board.nets.find((n) => n.name === routeNet)?.id ?? 0;
    patch((b) => ({
      ...b,
      zones: [
        ...b.zones,
        {
          uuid: newUuid(),
          netId,
          layer: activeLayer,
          priority: 0,
          clearance: 0.5,
          polygon: zonePoints,
        },
      ],
    }));
    setZonePoints([]);
  };
  return { toBoard, padAt, footprintAt, trackAt, viaAt, finishZone };
}

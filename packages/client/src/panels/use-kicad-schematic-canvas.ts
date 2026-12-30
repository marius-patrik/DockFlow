import { themeById } from '@dockflow/plugin-pcb/functions/customisation';
import { placedPins, symbolDefFor } from '@dockflow/plugin-pcb/functions/schematic';
import {
  cursorGeometry,
  rulerTicks,
  visibleGrid,
} from '@dockflow/plugin-pcb/functions/schematic-canvas';
import { displayReference } from '@dockflow/plugin-pcb/functions/schematic-symbols';
import { routeWire } from '@dockflow/plugin-pcb/functions/schematic-wiring';
import { symbolGraphicsFor } from '@dockflow/plugin-pcb/functions/symbol-library';
import { useEffect } from 'react';
import type { KicadPanelState } from '@/panels/use-kicad-panel-state';

export function useKicadSchematicCanvas(state: KicadPanelState) {
  const {
    preferences,
    schematic,
    routeMode,
    placing,
    selected,
    selectedIds,
    hoverNet,
    boxDrag,
    canvasRef,
    wireStart,
    cursor,
    view,
    relativeOrigin,
    cursorActive,
    grid,
  } = state;
  // Canvas rendering: grid, wires, junctions, labels, symbols + pins.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = parent.clientWidth * ratio;
    canvas.height = parent.clientHeight * ratio;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    const theme = themeById(preferences.schematicTheme).schematic;
    const foreground = theme.symbol;
    const muted = theme.grid;
    const accent = theme.wire;
    const toScreenX = (x: number) => view.x + x * view.scale;
    const toScreenY = (y: number) => view.y + y * view.scale;
    ctx.clearRect(0, 0, parent.clientWidth, parent.clientHeight);
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, parent.clientWidth, parent.clientHeight);
    // Grid (slice 42): viewport-clipped dots or lines at the
    // configured spacing, major every 5th, show/hide + style prefs.
    if (preferences.showGrid) {
      const visible = visibleGrid(
        view,
        { width: parent.clientWidth, height: parent.clientHeight },
        grid,
      );
      ctx.globalAlpha = 0.9;
      if (preferences.gridStyle === 'lines') {
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1;
        for (const line of visible.xs) {
          ctx.globalAlpha = line.major ? 0.55 : 0.25;
          ctx.beginPath();
          ctx.moveTo(toScreenX(line.at), 0);
          ctx.lineTo(toScreenX(line.at), parent.clientHeight);
          ctx.stroke();
        }
        for (const line of visible.ys) {
          ctx.globalAlpha = line.major ? 0.55 : 0.25;
          ctx.beginPath();
          ctx.moveTo(0, toScreenY(line.at));
          ctx.lineTo(parent.clientWidth, toScreenY(line.at));
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = muted;
        for (const xLine of visible.xs) {
          for (const yLine of visible.ys) {
            ctx.globalAlpha = xLine.major && yLine.major ? 0.95 : 0.6;
            ctx.fillRect(toScreenX(xLine.at), toScreenY(yLine.at), 1, 1);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
    for (const wire of schematic.wires) {
      const highlighted = hoverNet?.wireUuids.includes(wire.uuid);
      const isSelectedWire = selectedIds.includes(wire.uuid);
      ctx.strokeStyle = isSelectedWire ? theme.selection : (wire.color ?? accent);
      ctx.lineWidth =
        highlighted || isSelectedWire ? 3.5 : wire.kind === 'bus' ? 4 : (wire.width ?? 1.5);
      ctx.beginPath();
      wire.points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(toScreenX(x), toScreenY(y));
        else ctx.lineTo(toScreenX(x), toScreenY(y));
      });
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    for (const entry of schematic.busEntries) {
      ctx.beginPath();
      ctx.moveTo(toScreenX(entry.x), toScreenY(entry.y));
      ctx.lineTo(toScreenX(entry.x + entry.dx), toScreenY(entry.y + entry.dy));
      ctx.stroke();
    }
    ctx.strokeStyle = theme.selection;
    for (const nc of schematic.noConnects) {
      ctx.beginPath();
      ctx.moveTo(toScreenX(nc.x) - 4, toScreenY(nc.y) - 4);
      ctx.lineTo(toScreenX(nc.x) + 4, toScreenY(nc.y) + 4);
      ctx.moveTo(toScreenX(nc.x) + 4, toScreenY(nc.y) - 4);
      ctx.lineTo(toScreenX(nc.x) - 4, toScreenY(nc.y) + 4);
      ctx.stroke();
    }
    if (wireStart) {
      ctx.strokeStyle = accent;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      routeWire(wireStart, cursor, routeMode).forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(toScreenX(x), toScreenY(y));
        else ctx.lineTo(toScreenX(x), toScreenY(y));
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = theme.junction;
    for (const junction of schematic.junctions) {
      ctx.beginPath();
      ctx.arc(toScreenX(junction.x), toScreenY(junction.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `${Math.round(12 * preferences.fontScale)}px ${preferences.textFont}`;
    for (const label of schematic.labels) {
      ctx.fillStyle =
        selectedIds.includes(label.uuid) || hoverNet?.labelUuids.includes(label.uuid)
          ? theme.selection
          : (label.color ?? theme.label);
      ctx.save();
      ctx.translate(toScreenX(label.x), toScreenY(label.y));
      ctx.rotate(((label.angle ?? 0) * Math.PI) / 180);
      ctx.font = `${label.bold ? 'bold ' : ''}${label.italic ? 'italic ' : ''}${Math.round(((label.fontSize ?? 1.27) / 1.27) * 12 * preferences.fontScale)}px ${preferences.textFont}`;
      if (label.kind === 'netclass_flag') {
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillText(label.netClass ?? label.text, 8, -3);
      } else {
        ctx.fillText(label.text, 3, -3);
      }
      ctx.restore();
    }
    for (const sheet of schematic.sheets) {
      ctx.strokeStyle = foreground;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(
        toScreenX(sheet.x),
        toScreenY(sheet.y),
        sheet.width * view.scale,
        sheet.height * view.scale,
      );
      ctx.fillStyle = theme.text;
      ctx.fillText(sheet.name, toScreenX(sheet.x), toScreenY(sheet.y) - 6);
      ctx.fillStyle = theme.label;
      ctx.fillText(sheet.file, toScreenX(sheet.x), toScreenY(sheet.y + sheet.height) + 14);
      for (const pin of sheet.pins) {
        ctx.fillStyle = theme.pin;
        ctx.beginPath();
        ctx.arc(toScreenX(pin.x), toScreenY(pin.y), 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.text;
        const inward = pin.x <= sheet.x + sheet.width / 2;
        ctx.fillText(pin.name, toScreenX(pin.x) + (inward ? 6 : -6), toScreenY(pin.y) + 3);
      }
    }
    for (const placed of schematic.symbols) {
      const def = symbolDefFor(schematic, placed.libId);
      const isSelected = placed.uuid === selected || selectedIds.includes(placed.uuid);
      ctx.save();
      ctx.translate(toScreenX(placed.x), toScreenY(placed.y));
      ctx.rotate((placed.angle * Math.PI) / 180);
      if (placed.mirror === 'y') ctx.scale(-1, 1);
      if (placed.mirror === 'x') ctx.scale(1, -1);
      ctx.strokeStyle = isSelected ? theme.selection : foreground;
      ctx.lineWidth = isSelected ? 2 * preferences.selectionWidth : 1.4;
      const sx = (x: number) => x * view.scale;
      const sy = (y: number) => -y * view.scale;
      for (const graphic of def
        ? symbolGraphicsFor(def, placed.unit ?? 1, placed.bodyStyle ?? 1)
        : []) {
        ctx.beginPath();
        if (graphic.type === 'rectangle') {
          ctx.rect(
            sx(graphic.x1),
            sy(graphic.y1),
            sx(graphic.x2 - graphic.x1),
            sy(graphic.y2 - graphic.y1),
          );
        } else if (graphic.type === 'line') {
          graphic.points.forEach(([x, y], index) => {
            if (index === 0) ctx.moveTo(sx(x), sy(y));
            else ctx.lineTo(sx(x), sy(y));
          });
        } else if (graphic.type === 'circle') {
          ctx.arc(sx(graphic.x), sy(graphic.y), graphic.radius * view.scale, 0, Math.PI * 2);
        } else if (graphic.type === 'arc') {
          ctx.arc(
            sx(graphic.x),
            sy(graphic.y),
            graphic.radius * view.scale,
            (-graphic.endAngle * Math.PI) / 180,
            (-graphic.startAngle * Math.PI) / 180,
          );
        } else if (graphic.type === 'text') {
          ctx.fillStyle = foreground;
          ctx.fillText(graphic.text, sx(graphic.x), sy(graphic.y));
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = theme.text;
      ctx.fillText(
        displayReference(schematic, placed),
        toScreenX(placed.x) + 10,
        toScreenY(placed.y) - 8,
      );
      ctx.fillStyle = theme.text;
      ctx.fillText(placed.value, toScreenX(placed.x) + 10, toScreenY(placed.y) + 14);
      ctx.fillStyle = theme.pin;
      for (const pin of placedPins(schematic, placed)) {
        ctx.beginPath();
        ctx.arc(toScreenX(pin.x), toScreenY(pin.y), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (boxDrag) {
      const [x1, y1] = boxDrag.start;
      const [x2, y2] = boxDrag.current;
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1;
      ctx.setLineDash(x2 >= x1 ? [] : [5, 4]);
      ctx.strokeRect(
        toScreenX(Math.min(x1, x2)),
        toScreenY(Math.min(y1, y2)),
        Math.abs(x2 - x1) * view.scale,
        Math.abs(y2 - y1) * view.scale,
      );
      ctx.setLineDash([]);
    }
    if (placing) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = accent;
      ctx.strokeRect(toScreenX(cursor[0]) - 10, toScreenY(cursor[1]) - 10, 20, 20);
      ctx.globalAlpha = 1;
    }
    // Relative origin marker (slice 42).
    if (relativeOrigin[0] !== 0 || relativeOrigin[1] !== 0) {
      const ox = toScreenX(relativeOrigin[0]);
      const oy = toScreenY(relativeOrigin[1]);
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.moveTo(ox - 9, oy);
      ctx.lineTo(ox + 9, oy);
      ctx.moveTo(ox, oy - 9);
      ctx.lineTo(ox, oy + 9);
      ctx.stroke();
    }
    // Rulers (slice 42): top + left strips with nice-step ticks.
    if (preferences.showRulers) {
      const viewport = { width: parent.clientWidth, height: parent.clientHeight };
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, viewport.width, 18);
      ctx.fillRect(0, 0, 18, viewport.height);
      ctx.strokeStyle = muted;
      ctx.fillStyle = theme.text;
      ctx.lineWidth = 1;
      ctx.font = '9px sans-serif';
      for (const tick of rulerTicks(view, viewport, 'x')) {
        ctx.beginPath();
        ctx.moveTo(tick.px, tick.major ? 8 : 13);
        ctx.lineTo(tick.px, 18);
        ctx.stroke();
        if (tick.major) ctx.fillText(tick.label, tick.px + 2, 9);
      }
      for (const tick of rulerTicks(view, viewport, 'y')) {
        ctx.beginPath();
        ctx.moveTo(tick.major ? 8 : 13, tick.px);
        ctx.lineTo(18, tick.px);
        ctx.stroke();
        if (tick.major) {
          ctx.save();
          ctx.translate(9, tick.px - 2);
          ctx.rotate(-Math.PI / 2);
          ctx.fillText(tick.label, 0, 0);
          ctx.restore();
        }
      }
    }
    // Drawn cursor per preference (slice 42).
    if (cursorActive) {
      const geometry = cursorGeometry(preferences.cursor, { x: cursor[0], y: cursor[1] }, view, {
        width: parent.clientWidth,
        height: parent.clientHeight,
      });
      ctx.strokeStyle = theme.selection;
      ctx.lineWidth = 1.2;
      for (const segment of geometry.segments) {
        ctx.beginPath();
        ctx.moveTo(segment.x1, segment.y1);
        ctx.lineTo(segment.x2, segment.y2);
        ctx.stroke();
      }
      if (geometry.dotRadius > 0) {
        ctx.fillStyle = theme.selection;
        ctx.beginPath();
        ctx.arc(toScreenX(cursor[0]), toScreenY(cursor[1]), geometry.dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [
    schematic,
    view,
    selected,
    selectedIds,
    hoverNet,
    boxDrag,
    wireStart,
    cursor,
    placing,
    preferences,
    grid,
    routeMode,
    relativeOrigin,
    cursorActive,
    canvasRef,
  ]);
}

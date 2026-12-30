import { KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM } from '@dockflow/plugin-pcb/functions/canvas-stroke-widths';
import type { Schematic } from '@dockflow/plugin-pcb/functions/schematic';
import { unitSuffix } from '@dockflow/plugin-pcb/functions/schematic-symbols';
import {
  type SymbolDef,
  symbolGraphicsFor,
  symbolPinsFor,
} from '@dockflow/plugin-pcb/functions/symbol-library';
import type { RefObject } from 'react';

export interface PlacingSymbol {
  def: SymbolDef;
  unit: number;
  bodyStyle: 1 | 2;
  reference?: string | undefined;
}

export interface Props {
  schematic: Schematic;
  accountKey: string;
  selectedUuid: string | null;
  placing: PlacingSymbol | null;
  lastPlacedLibId: string | null;
  searchRef: RefObject<HTMLInputElement | null>;
  onPlacingChange: (placing: PlacingSymbol | null) => void;
  onCommit: (label: string, next: Schematic) => void;
  onEditInSymbolEditor: (def: SymbolDef, copy: boolean) => void;
}

export function SymbolPreview({
  def,
  unit,
  bodyStyle,
}: {
  def: SymbolDef;
  unit: number;
  bodyStyle: 1 | 2;
}) {
  const graphics = symbolGraphicsFor(def, unit, bodyStyle);
  const pins = symbolPinsFor(def, unit, bodyStyle);
  const xs = [...pins.map((pin) => pin.x), -7.62, 7.62];
  const ys = [...pins.map((pin) => pin.y), -7.62, 7.62];
  const minX = Math.min(...xs) - 2.54;
  const maxX = Math.max(...xs) + 2.54;
  const minY = Math.min(...ys) - 2.54;
  const maxY = Math.max(...ys) + 2.54;
  return (
    <svg
      viewBox={`${minX} ${-maxY} ${maxX - minX} ${maxY - minY}`}
      className="h-24 w-full rounded-md border bg-background text-foreground"
      role="img"
      aria-label={`Preview of ${def.libId} unit ${unitSuffix(unit)}`}
    >
      {graphics.map((graphic, index) => {
        const key = `${graphic.type}-${index}`;
        if (graphic.type === 'rectangle')
          return (
            <rect
              key={key}
              x={Math.min(graphic.x1, graphic.x2)}
              y={-Math.max(graphic.y1, graphic.y2)}
              width={Math.abs(graphic.x2 - graphic.x1)}
              height={Math.abs(graphic.y2 - graphic.y1)}
              fill="none"
              stroke="currentColor"
              strokeWidth={KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM}
            />
          );
        if (graphic.type === 'circle')
          return (
            <circle
              key={key}
              cx={graphic.x}
              cy={-graphic.y}
              r={graphic.radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM}
            />
          );
        if (graphic.type === 'line')
          return (
            <polyline
              key={key}
              points={graphic.points.map(([x, y]) => `${x},${-y}`).join(' ')}
              fill="none"
              stroke="currentColor"
              strokeWidth={KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM}
            />
          );
        if (graphic.type === 'arc') {
          const start = [
            graphic.x + graphic.radius * Math.cos((graphic.startAngle * Math.PI) / 180),
            graphic.y + graphic.radius * Math.sin((graphic.startAngle * Math.PI) / 180),
          ];
          const end = [
            graphic.x + graphic.radius * Math.cos((graphic.endAngle * Math.PI) / 180),
            graphic.y + graphic.radius * Math.sin((graphic.endAngle * Math.PI) / 180),
          ];
          return (
            <path
              key={key}
              d={`M ${start[0]} ${-(start[1] as number)} A ${graphic.radius} ${graphic.radius} 0 0 0 ${end[0]} ${-(end[1] as number)}`}
              fill="none"
              stroke="currentColor"
              strokeWidth={KICAD_SCHEMATIC_SYMBOL_PREVIEW_STROKE_WIDTH_MM}
            />
          );
        }
        return (
          <text key={key} x={graphic.x} y={-graphic.y} fontSize={graphic.size} fill="currentColor">
            {graphic.text}
          </text>
        );
      })}
      {pins.map((pin) => (
        <g key={`${pin.number}-${pin.unit ?? 0}-${pin.bodyStyle ?? 1}`}>
          <circle cx={pin.x} cy={-pin.y} r={0.4} fill="currentColor" />
          <text x={pin.x + 0.6} y={-pin.y - 0.6} fontSize={1.6} fill="currentColor">
            {pin.number}
          </text>
        </g>
      ))}
    </svg>
  );
}

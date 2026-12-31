import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useId, useRef, useState } from 'react';

import { addFreeformLine } from '../../functions/illustrator/add-freeform-line';
import { addFreeformPoint } from '../../functions/illustrator/add-freeform-point';
import { addGradientStop } from '../../functions/illustrator/add-gradient-stop';
import { createGradientMesh } from '../../functions/illustrator/create-gradient-mesh';
import { defaultFreeform } from '../../functions/illustrator/default-freeform';
import { deleteFreeformLine } from '../../functions/illustrator/delete-freeform-line';
import { deleteFreeformPoint } from '../../functions/illustrator/delete-freeform-point';
import { gradientStopColor } from '../../functions/illustrator/gradient-stop-color';
import { meshPointOp } from '../../functions/illustrator/mesh-point-op';
import type { GradientPaint, Swatch } from '../../functions/illustrator/model';
import { moveGradientStop } from '../../functions/illustrator/move-gradient-stop';
import { releaseMesh } from '../../functions/illustrator/release-mesh';
import { removeGradientStop } from '../../functions/illustrator/remove-gradient-stop';
import { reverseGradient } from '../../functions/illustrator/reverse-gradient';
import { setGradientStop } from '../../functions/illustrator/set-gradient-stop';
import { updateFreeformPoint } from '../../functions/illustrator/update-freeform-point';

/** Gradient panel editor (parity §8): stop bar with draggable stops +
 * midpoint diamonds, freeform points/lines, mesh grid. */
function Num({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex items-center gap-1 text-xs text-muted-foreground">
      {label}
      <NumericInput
        id={id}
        className="h-7 w-16 px-1 text-xs"
        value={value}
        min={min}
        max={max}
        step={step}
        aria-label={label}
        onChange={onChange}
      />
    </label>
  );
}

export function GradientEditor({
  paint,
  swatches,
  isStroke,
  onChange,
}: {
  paint: GradientPaint;
  swatches: Swatch[];
  isStroke?: boolean | undefined;
  onChange: (paint: GradientPaint) => void;
}) {
  const [selectedStop, setSelectedStop] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const sorted = [...paint.stops].sort((a, b) => a.offset - b.offset);
  const stop = sorted[Math.min(selectedStop, sorted.length - 1)];
  // Stops carry no id: key by colour identity (not offset/midpoint, so
  // dragging a stop does not remount it), occurrence-suffixed for duplicates.
  const seenStops = new Map<string, number>();
  const stopKeys = sorted.map((s) => {
    const identity = `${s.color}|${s.opacity}|${s.swatchId ?? ''}|${s.tint ?? ''}`;
    const occurrence = seenStops.get(identity) ?? 0;
    seenStops.set(identity, occurrence + 1);
    return `${identity}#${occurrence}`;
  });
  const ff = paint.gradientType === 'freeform' ? defaultFreeform(paint) : null;
  const barOffset = (clientX: number) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return 0.5;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };
  const drag = (apply: (offset: number) => void) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const move = (e: PointerEvent) => apply(barOffset(e.clientX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <ChoiceSelect
          className="h-7 rounded border bg-background px-1 text-xs"
          aria-label="Gradient type"
          value={paint.gradientType}
          onValueChange={(event) => {
            const type = event as GradientPaint['gradientType'];
            let next: GradientPaint = { ...paint, gradientType: type };
            if (type === 'freeform') next = { ...next, freeform: defaultFreeform(next) };
            if (type === 'mesh' && !next.mesh) next = createGradientMesh(next);
            onChange(next);
          }}
        >
          <option value="linear">Linear</option>
          <option value="radial">Radial</option>
          <option value="freeform">Freeform</option>
          <option value="mesh">Mesh</option>
        </ChoiceSelect>
        {paint.gradientType === 'linear' && (
          <Num
            label="Angle"
            value={paint.angle}
            min={-360}
            max={360}
            onChange={(angle) => onChange({ ...paint, angle })}
          />
        )}
        {paint.gradientType === 'radial' && (
          <>
            <Num
              label="Aspect"
              value={paint.aspectRatio}
              min={0.1}
              max={4}
              step={0.1}
              onChange={(aspectRatio) => onChange({ ...paint, aspectRatio })}
            />
            <Num
              label="Focal X %"
              value={(paint.focal?.x ?? 0.5) * 100}
              min={0}
              max={100}
              onChange={(x) =>
                onChange({ ...paint, focal: { x: x / 100, y: paint.focal?.y ?? 0.5 } })
              }
            />
            <Num
              label="Focal Y %"
              value={(paint.focal?.y ?? 0.5) * 100}
              min={0}
              max={100}
              onChange={(y) =>
                onChange({ ...paint, focal: { x: paint.focal?.x ?? 0.5, y: y / 100 } })
              }
            />
          </>
        )}
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() => onChange(reverseGradient(paint))}
        >
          Reverse
        </Button>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Checkbox
            checked={paint.dither === true}
            aria-label="Dither"
            onCheckedChange={(e) => onChange({ ...paint, dither: e ? true : undefined })}
          />
          Dither
        </label>
        {isStroke && (
          <ChoiceSelect
            className="h-7 rounded border bg-background px-1 text-xs"
            aria-label="Stroke gradient mode"
            value={paint.strokeMode ?? 'within'}
            onValueChange={(e) =>
              onChange({ ...paint, strokeMode: e as GradientPaint['strokeMode'] })
            }
          >
            <option value="within">Within stroke</option>
            <option value="along">Along stroke</option>
            <option value="across">Across stroke</option>
          </ChoiceSelect>
        )}
      </div>

      {/* Stop bar: click adds a stop, drag stops and midpoint diamonds. */}
      <div
        ref={barRef}
        className="relative h-6 cursor-copy rounded border"
        role="slider"
        aria-label="Gradient stops"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((stop?.offset ?? 0) * 100)}
        tabIndex={0}
        style={{
          background: `linear-gradient(90deg, ${sorted.map((s) => `${gradientStopColor(s, swatches)} ${Math.round(s.offset * 100)}%`).join(', ')})`,
        }}
        onPointerDown={(event) => {
          const offset = barOffset(event.clientX);
          onChange(addGradientStop(paint, offset, swatches));
        }}
        onKeyDown={(event) => {
          if (!stop) return;
          if (event.key === 'ArrowLeft')
            onChange(moveGradientStop(paint, selectedStop, stop.offset - 0.01));
          if (event.key === 'ArrowRight')
            onChange(moveGradientStop(paint, selectedStop, stop.offset + 0.01));
        }}
      >
        {sorted.map((s, index) => (
          <Button
            variant="plain"
            size="none"
            key={stopKeys[index]}
            type="button"
            aria-label={`Gradient stop ${index + 1} at ${Math.round(s.offset * 100)}%`}
            className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${index === selectedStop ? 'border-foreground' : 'border-white'}`}
            style={{ left: `${s.offset * 100}%`, background: gradientStopColor(s, swatches) }}
            onPointerDown={(event) => {
              setSelectedStop(index);
              drag((offset) => onChange(moveGradientStop(paint, index, offset)))(event);
            }}
          />
        ))}
        {sorted.slice(0, -1).map((s, index) => {
          const next = sorted[index + 1] ?? s;
          const mid = s.offset + (next.offset - s.offset) * (s.midpoint ?? 0.5);
          return (
            <Button
              variant="plain"
              size="none"
              key={`mid-${stopKeys[index]}-${stopKeys[index + 1] ?? ''}`}
              type="button"
              aria-label={`Midpoint ${index + 1}`}
              className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-foreground bg-background"
              style={{ left: `${mid * 100}%` }}
              onPointerDown={drag((offset) => {
                const span = next.offset - s.offset || 1;
                onChange(setGradientStop(paint, index, { midpoint: (offset - s.offset) / span }));
              })}
            />
          );
        })}
      </div>

      {stop && (
        <div className="flex flex-wrap items-center gap-1">
          <ColorPicker
            value={gradientStopColor(stop, swatches)}
            label={`Stop ${selectedStop + 1} colour`}
            className="min-w-0 flex-1"
            inputClassName="hidden"
            onChange={(color) =>
              onChange(setGradientStop(paint, selectedStop, { color, swatchId: undefined }))
            }
          />
          <Num
            label="Loc %"
            value={stop.offset * 100}
            min={0}
            max={100}
            onChange={(v) => onChange(moveGradientStop(paint, selectedStop, v / 100))}
          />
          <Num
            label="α%"
            value={stop.opacity * 100}
            min={0}
            max={100}
            onChange={(v) => onChange(setGradientStop(paint, selectedStop, { opacity: v / 100 }))}
          />
          {selectedStop < sorted.length - 1 && (
            <Num
              label="Mid %"
              value={(stop.midpoint ?? 0.5) * 100}
              min={1}
              max={99}
              onChange={(v) =>
                onChange(setGradientStop(paint, selectedStop, { midpoint: v / 100 }))
              }
            />
          )}
          <ChoiceSelect
            className="h-7 max-w-32 rounded border bg-background px-1 text-xs"
            aria-label="Stop swatch link"
            value={stop.swatchId ?? ''}
            onValueChange={(e) =>
              onChange(setGradientStop(paint, selectedStop, { swatchId: e || undefined }))
            }
          >
            <option value="">No swatch link</option>
            {swatches
              .filter((s) => s.kind === 'spot' || s.global)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.kind === 'spot' ? ' (spot)' : ''}
                </option>
              ))}
          </ChoiceSelect>
          {stop.swatchId && (
            <Num
              label="Tint %"
              value={stop.tint ?? 100}
              min={0}
              max={100}
              onChange={(tint) => onChange(setGradientStop(paint, selectedStop, { tint }))}
            />
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-1 text-xs"
            disabled={paint.stops.length <= 2}
            onClick={() => onChange(removeGradientStop(paint, selectedStop))}
          >
            Remove stop
          </Button>
        </div>
      )}

      {ff && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <ChoiceSelect
              className="h-7 rounded border bg-background px-1 text-xs"
              aria-label="Freeform mode"
              value={ff.mode}
              onValueChange={(e) =>
                onChange({
                  ...paint,
                  freeform: { ...ff, mode: e as 'points' | 'lines' },
                })
              }
            >
              <option value="points">Points</option>
              <option value="lines">Lines</option>
            </ChoiceSelect>
            <Num
              label="Spread"
              value={ff.spread}
              min={1}
              max={100}
              onChange={(spread) => onChange({ ...paint, freeform: { ...ff, spread } })}
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => onChange(addFreeformPoint(paint, {}))}
            >
              Add point
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() =>
                onChange(
                  addFreeformLine(paint, [
                    { x: 0.15, y: 0.3, color: '#e03131' },
                    { x: 0.5, y: 0.6, color: '#f08c00' },
                    { x: 0.85, y: 0.3, color: '#1971c2' },
                  ]),
                )
              }
            >
              Add line
            </Button>
          </div>
          {ff.points.map((point) => (
            <div key={point.id} className="flex items-center gap-1">
              <ColorPicker
                value={gradientStopColor(point, swatches)}
                label="Freeform point colour"
                className="min-w-0 flex-1"
                inputClassName="hidden"
                onChange={(color) =>
                  onChange(updateFreeformPoint(paint, point.id, { color, swatchId: undefined }))
                }
              />
              <Num
                label="X %"
                value={point.x * 100}
                min={0}
                max={100}
                onChange={(v) => onChange(updateFreeformPoint(paint, point.id, { x: v / 100 }))}
              />
              <Num
                label="Y %"
                value={point.y * 100}
                min={0}
                max={100}
                onChange={(v) => onChange(updateFreeformPoint(paint, point.id, { y: v / 100 }))}
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1 text-xs"
                aria-label="Delete freeform point"
                onClick={() => onChange(deleteFreeformPoint(paint, point.id))}
              >
                −
              </Button>
            </div>
          ))}
          {ff.lines.map((line, li) => (
            <div key={line.id} className="flex items-center gap-1 text-xs text-muted-foreground">
              <span>
                Line {li + 1}: {line.stops.length} stops
              </span>
              {line.stops.map((point) => (
                <ColorPicker
                  key={point.id}
                  value={gradientStopColor(point, swatches)}
                  label="Freeform line stop colour"
                  inputClassName="hidden"
                  onChange={(color) =>
                    onChange(updateFreeformPoint(paint, point.id, { color, swatchId: undefined }))
                  }
                />
              ))}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-1 text-xs"
                aria-label={`Delete line ${li + 1}`}
                onClick={() => onChange(deleteFreeformLine(paint, line.id))}
              >
                −
              </Button>
            </div>
          ))}
        </div>
      )}

      {paint.gradientType === 'mesh' && paint.mesh && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Num
              label="Rows"
              value={paint.mesh.rows}
              min={1}
              max={32}
              onChange={(rows) => onChange(createGradientMesh(paint, rows, paint.mesh?.cols ?? 2))}
            />
            <Num
              label="Cols"
              value={paint.mesh.cols}
              min={1}
              max={32}
              onChange={(cols) => onChange(createGradientMesh(paint, paint.mesh?.rows ?? 2, cols))}
            />
            <ChoiceSelect
              className="h-7 rounded border bg-background px-1 text-xs"
              aria-label="Mesh appearance"
              defaultValue="flat"
              onValueChange={(e) =>
                onChange(
                  createGradientMesh(paint, paint.mesh?.rows ?? 2, paint.mesh?.cols ?? 2, {
                    appearance: e as 'flat' | 'to-center' | 'to-edge',
                  }),
                )
              }
            >
              <option value="flat">Flat</option>
              <option value="to-center">To centre</option>
              <option value="to-edge">To edge</option>
            </ChoiceSelect>
            <Num
              label="Highlight %"
              value={0}
              min={0}
              max={100}
              onChange={(highlight) =>
                onChange(
                  createGradientMesh(paint, paint.mesh?.rows ?? 2, paint.mesh?.cols ?? 2, {
                    highlight,
                  }),
                )
              }
            />
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => onChange(meshPointOp(paint, { kind: 'add-row' }))}
            >
              Add row
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => onChange(meshPointOp(paint, { kind: 'add-col' }))}
            >
              Add column
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => onChange(releaseMesh(paint))}
            >
              Release mesh
            </Button>
          </div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${paint.mesh.cols + 1}, minmax(0, 1fr))` }}
          >
            {paint.mesh.points.map((point) => (
              <ColorPicker
                key={point.id}
                value={gradientStopColor(point, swatches)}
                label="Mesh point colour"
                inputClassName="hidden"
                onChange={(color) =>
                  onChange(
                    meshPointOp(paint, {
                      kind: 'update',
                      pointId: point.id,
                      patch: { color, swatchId: undefined },
                    }),
                  )
                }
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

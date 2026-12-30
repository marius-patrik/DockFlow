import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useId } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { builtinPatternLibraries } from '@/lib/illustrator/builtin-pattern-libraries';
import type { PatternMotif, PatternPaint, PatternTileType } from '@/lib/illustrator/model';
import { PATTERN_TILE_TYPES } from '@/lib/illustrator/patterns';
import { transformPatternOnly } from '@/lib/illustrator/transform-pattern-only';

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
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
        aria-label={label}
        onChange={onChange}
      />
    </label>
  );
}

/** Pattern Options editor (parity §8): tile type/size/overlap,
 * editing-mode options, transform-pattern-only, library presets. */
export function PatternEditor({
  paint,
  onChange,
}: {
  paint: PatternPaint;
  onChange: (paint: PatternPaint) => void;
}) {
  const selectClass = 'h-7 w-full rounded border bg-background px-1 text-xs';
  const editing = paint.editing ?? { dimCopies: true, showTileEdge: true, copies: 5, fade: 0.5 };
  const patchEditing = (patch: Partial<typeof editing>) =>
    onChange({ ...paint, editing: { ...editing, ...patch } });
  return (
    <div className="space-y-2">
      <select
        className={selectClass}
        aria-label="Pattern motif"
        value={paint.motif}
        onChange={(event) => onChange({ ...paint, motif: event.target.value as PatternMotif })}
      >
        {(['stripes', 'dots', 'checker', 'crosshatch', 'grid'] as PatternMotif[]).map((motif) => (
          <option key={motif} value={motif}>
            {motif}
          </option>
        ))}
      </select>
      <select
        className={selectClass}
        aria-label="Pattern tile type"
        value={paint.tileType ?? 'grid'}
        onChange={(event) =>
          onChange({ ...paint, tileType: event.target.value as PatternTileType })
        }
      >
        {PATTERN_TILE_TYPES.map((tileType) => (
          <option key={tileType} value={tileType}>
            {tileType.replace('-', ' ')}
          </option>
        ))}
      </select>
      <ColorPicker
        value={paint.foreground}
        label="Pattern foreground"
        onChange={(foreground) => onChange({ ...paint, foreground })}
      />
      <ColorPicker
        value={paint.background ?? '#ffffff'}
        label="Pattern background"
        onChange={(background) => onChange({ ...paint, background })}
      />
      <div className="flex flex-wrap gap-2">
        <NumberField
          label="Tile W"
          value={paint.tileWidth ?? paint.scale}
          min={2}
          max={2000}
          onChange={(tileWidth) => onChange({ ...paint, tileWidth })}
        />
        <NumberField
          label="Tile H"
          value={paint.tileHeight ?? paint.scale}
          min={2}
          max={2000}
          onChange={(tileHeight) => onChange({ ...paint, tileHeight })}
        />
        <NumberField
          label="Rotate"
          value={paint.rotation}
          min={-360}
          max={360}
          onChange={(rotation) => onChange({ ...paint, rotation })}
        />
        <NumberField
          label="Offset X"
          value={paint.offsetX}
          min={-2000}
          max={2000}
          onChange={(offsetX) => onChange({ ...paint, offsetX })}
        />
        <NumberField
          label="Offset Y"
          value={paint.offsetY}
          min={-2000}
          max={2000}
          onChange={(offsetY) => onChange({ ...paint, offsetY })}
        />
      </div>
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={paint.overlapFront !== false}
          onChange={(e) => onChange({ ...paint, overlapFront: e.target.checked })}
        />
        Overlap: front copies on top
      </label>
      <fieldset className="space-y-1 rounded border p-2">
        <legend className="px-1 text-caption text-muted-foreground">Pattern editing mode</legend>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={editing.dimCopies}
            onChange={(e) => patchEditing({ dimCopies: e.target.checked })}
          />{' '}
          Dim copies
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={editing.showTileEdge}
            onChange={(e) => patchEditing({ showTileEdge: e.target.checked })}
          />{' '}
          Show tile edge
        </label>
        <div className="flex flex-wrap gap-2">
          <NumberField
            label="Copies"
            value={editing.copies}
            min={1}
            max={9}
            onChange={(copies) => patchEditing({ copies })}
          />
          <NumberField
            label="Fade %"
            value={Math.round(editing.fade * 100)}
            min={0}
            max={100}
            onChange={(fade) => patchEditing({ fade: fade / 100 })}
          />
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-1">
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1 text-xs"
          onClick={() => onChange(transformPatternOnly(paint, { dx: 8 }))}
        >
          Move tile →
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1 text-xs"
          onClick={() => onChange(transformPatternOnly(paint, { rotation: 15 }))}
        >
          Rotate tile 15°
        </Button>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="rounded border px-2 py-1 text-xs"
          onClick={() => onChange(transformPatternOnly(paint, { scaleX: 1.25, scaleY: 1.25 }))}
        >
          Scale tile +25%
        </Button>
      </div>
      <select
        className={selectClass}
        aria-label="Pattern library preset"
        value=""
        onChange={(event) => {
          const [lib, name] = event.target.value.split('::');
          const found = builtinPatternLibraries()
            .find((l) => l.name === lib)
            ?.patterns.find((p) => p.name === name);
          if (found) onChange({ ...found.paint, swatchId: paint.swatchId });
        }}
      >
        <option value="">Pattern library preset…</option>
        {builtinPatternLibraries().map((lib) => (
          <optgroup key={lib.name} label={lib.name}>
            {lib.patterns.map((p) => (
              <option key={p.name} value={`${lib.name}::${p.name}`}>
                {p.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {paint.artwork?.length ? (
        <p className="text-caption text-muted-foreground">
          Artwork pattern: {paint.artwork.length} tile object(s)
        </p>
      ) : null}
    </div>
  );
}

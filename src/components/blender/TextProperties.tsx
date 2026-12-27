import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { BlenderObject, BlenderText } from '@/lib/blender/scene-types';

/** Text properties (slice 9): body, font, alignment, spacing,
 * shear, extrude/bevel/offset/resolution, fill, text-box wrap and
 * follow-curve. Mutations go through the server procedures (the
 * same API agents use over MCP), which re-shape and re-evaluate. */
interface Props {
  text: BlenderText;
  fonts: Array<{ family: string; styles: string[] }>;
  curveObjects: BlenderObject[];
  onUpdateText: (text: BlenderText) => void;
  onConvertToMesh: () => void;
  onConvertToCurve: () => void;
}

const SPECIAL_CHARACTERS = [
  '©',
  '®',
  '™',
  '°',
  '±',
  '×',
  '÷',
  '€',
  '£',
  '¥',
  '§',
  '¶',
  '•',
  '—',
  '–',
  '…',
];

function NumberField(props: {
  label: string;
  value: number;
  step?: string | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

function SelectField<T extends string>(props: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <select
        id={id}
        className="h-8 w-full rounded-md border bg-transparent px-1 text-xs text-foreground"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as T)}
      >
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TextProperties({
  text,
  fonts,
  curveObjects,
  onUpdateText,
  onConvertToMesh,
  onConvertToCurve,
}: Props) {
  const set = (patch: Partial<BlenderText>) => onUpdateText({ ...text, ...patch });
  const bodyId = useId();
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Text · {[...text.body].length} characters
      </p>
      <label htmlFor={bodyId} className="block text-xs text-muted-foreground">
        Body
        <textarea
          id={bodyId}
          className="min-h-16 w-full rounded-md border bg-transparent p-1 text-xs text-foreground"
          value={text.body}
          onChange={(e) => set({ body: e.target.value })}
        />
      </label>
      <div className="flex flex-wrap gap-1">
        {SPECIAL_CHARACTERS.map((character) => (
          <Button
            key={character}
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => set({ body: text.body + character })}
          >
            {character}
          </Button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <SelectField
          label="Font"
          value={text.fontFamily}
          options={(fonts.length > 0 ? fonts : [{ family: text.fontFamily, styles: [] }]).map(
            (font) => [font.family, font.family] as [string, string],
          )}
          onChange={(fontFamily) => set({ fontFamily })}
        />
        <NumberField label="Size" value={text.size} onChange={(size) => set({ size })} />
        <SelectField
          label="Align X"
          value={text.alignX}
          options={[
            ['left', 'Left'],
            ['center', 'Center'],
            ['right', 'Right'],
            ['justify', 'Justify'],
          ]}
          onChange={(alignX) => set({ alignX })}
        />
        <SelectField
          label="Align Y"
          value={text.alignY}
          options={[
            ['top', 'Top'],
            ['topBaseline', 'Top Baseline'],
            ['middle', 'Middle'],
            ['bottomBaseline', 'Bottom Baseline'],
            ['bottom', 'Bottom'],
          ]}
          onChange={(alignY) => set({ alignY })}
        />
        <NumberField
          label="Character spacing"
          value={text.characterSpacing}
          step="0.1"
          onChange={(characterSpacing) => set({ characterSpacing })}
        />
        <NumberField
          label="Word spacing"
          value={text.wordSpacing}
          step="0.1"
          onChange={(wordSpacing) => set({ wordSpacing })}
        />
        <NumberField
          label="Line spacing"
          value={text.lineSpacing}
          step="0.1"
          onChange={(lineSpacing) => set({ lineSpacing })}
        />
        <NumberField label="Shear" value={text.shear} onChange={(shear) => set({ shear })} />
        <NumberField
          label="Extrude"
          value={text.extrudeDepth}
          onChange={(extrudeDepth) => set({ extrudeDepth })}
        />
        <NumberField
          label="Bevel depth"
          value={text.bevelDepth}
          step="0.01"
          onChange={(bevelDepth) => set({ bevelDepth })}
        />
        <NumberField
          label="Bevel resolution"
          value={text.bevelResolution}
          step="1"
          onChange={(bevelResolution) => set({ bevelResolution: Math.round(bevelResolution) })}
        />
        <NumberField
          label="Offset"
          value={text.offset}
          step="0.01"
          onChange={(offset) => set({ offset })}
        />
        <NumberField
          label="Resolution"
          value={text.resolution}
          step="1"
          onChange={(resolution) => set({ resolution: Math.max(1, Math.round(resolution)) })}
        />
        <NumberField
          label="Text box width (0 = off)"
          value={text.textBoxWidth}
          step="0.5"
          onChange={(textBoxWidth) => set({ textBoxWidth })}
        />
        <SelectField
          label="Fill mode"
          value={text.fillMode}
          options={[
            ['both', 'Both'],
            ['front', 'Front'],
            ['back', 'Back'],
            ['none', 'None'],
          ]}
          onChange={(fillMode) => set({ fillMode })}
        />
        <SelectField
          label="Follow curve"
          value={text.followCurveId ?? ''}
          options={[
            ['', 'None'],
            ...curveObjects.map((object) => [object.id, object.name] as [string, string]),
          ]}
          onChange={(followCurveId) => set({ followCurveId: followCurveId || null })}
        />
      </div>
      <div className="flex gap-1">
        <Button
          size="sm"
          variant={text.bold ? 'default' : 'outline'}
          onClick={() => set({ bold: !text.bold })}
        >
          Bold
        </Button>
        <Button
          size="sm"
          variant={text.italic ? 'default' : 'outline'}
          onClick={() => set({ italic: !text.italic })}
        >
          Italic
        </Button>
        <Button size="sm" variant="outline" onClick={onConvertToCurve}>
          To Curve
        </Button>
        <Button size="sm" variant="outline" onClick={onConvertToMesh}>
          To Mesh
        </Button>
      </div>
    </div>
  );
}

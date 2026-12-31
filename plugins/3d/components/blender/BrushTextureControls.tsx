import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useId } from 'react';
import {
  BRUSH_TEXTURE_KINDS,
  BRUSH_TEXTURE_MAPPINGS,
  type BrushTexture,
  defaultBrushTexture,
} from '../../functions/sculpt-texture';

/** Texture-mask controls (slice 19), shared by sculpt and paint
 * properties: procedural kinds + image upload (decoded to a
 * bounded grayscale grid client-side; sampling runs server-side
 * in the brush engine), tiled/stencil/3D mapping. */
interface Props {
  texture: BrushTexture | undefined;
  onChange: (texture: BrushTexture) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const label = (value: string) =>
  value === '3d' ? '3D' : value.replace(/^./, (c) => c.toUpperCase());

export function BrushTextureControls({ texture, onChange }: Props) {
  const current = texture ?? defaultBrushTexture();
  const set = (patch: Partial<BrushTexture>) => onChange({ ...current, ...patch });
  const kindId = useId();
  const mappingId = useId();
  const fieldId = useId();

  const loadImage = async (file: File) => {
    const bitmap = await createImageBitmap(file);
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(bitmap, 0, 0, size, size);
    const pixels = context.getImageData(0, 0, size, size).data;
    const data: number[] = [];
    for (let i = 0; i < size * size; i++) {
      const r = pixels[i * 4] ?? 0;
      const g = pixels[i * 4 + 1] ?? 0;
      const b = pixels[i * 4 + 2] ?? 0;
      data.push(Math.round(((r + g + b) / 765) * 1000) / 1000);
    }
    set({ kind: 'image', image: { width: size, height: size, data } });
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Texture mask</p>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor={kindId} className="block text-xs text-muted-foreground">
          Texture
          <ChoiceSelect
            id={kindId}
            className={selectClass}
            value={current.kind}
            onValueChange={(e) => set({ kind: e as BrushTexture['kind'] })}
          >
            {BRUSH_TEXTURE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {label(kind)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label htmlFor={mappingId} className="block text-xs text-muted-foreground">
          Mapping
          <ChoiceSelect
            id={mappingId}
            className={selectClass}
            value={current.mapping}
            onValueChange={(e) => set({ mapping: e as BrushTexture['mapping'] })}
          >
            {BRUSH_TEXTURE_MAPPINGS.map((mapping) => (
              <option key={mapping} value={mapping}>
                {label(mapping)}
              </option>
            ))}
          </ChoiceSelect>
        </label>
      </div>
      {current.kind !== 'none' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['Scale', 'scale', 0.5],
                ['Rotation', 'rotation', 5],
                ['Strength', 'strength', 0.05],
              ] as Array<[string, 'scale' | 'rotation' | 'strength', number]>
            ).map(([fieldLabel, field, step]) => (
              <label
                key={field}
                htmlFor={`${fieldId}-${field}`}
                className="block text-xs text-muted-foreground"
              >
                {fieldLabel}
                <NumericInput
                  id={`${fieldId}-${field}`}
                  step={step}
                  value={Number(current[field].toFixed(3))}
                  onChange={(next) => set({ [field]: next })}
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <label className="flex items-center gap-1">
              <Checkbox checked={current.invert} onCheckedChange={(e) => set({ invert: e })} />
              Invert texture
            </label>
            <label className="flex items-center gap-1">
              Image
              <input
                type="file"
                accept="image/*"
                className="max-w-36 text-xs"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadImage(file);
                  e.target.value = '';
                }}
              />
            </label>
            {current.kind === 'image' && current.image && (
              <span>
                {current.image.width}×{current.image.height} loaded
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

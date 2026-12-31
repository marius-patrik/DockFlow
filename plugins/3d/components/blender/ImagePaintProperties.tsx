import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useEffect, useId, useRef, useState } from 'react';
import {
  type ImageOperator,
  imagePixels,
  imageStatistics,
  PAINT_BLEND_MODES,
  PAINT_CHANNELS,
  type PaintSlotOperator,
} from '../../functions/images';
import { hexToLinear } from '../../functions/materials';
import type {
  BlenderGeneratedImageType,
  BlenderImage,
  BlenderMaterial,
  BlenderPaintBlendMode,
  BlenderPaintSlot,
  BlenderSceneDocument,
  Vec2,
  Vec3,
} from '../../functions/scene-types';

/** Image data-blocks + texture paint slots (slice 23, §8):
 * generate/upload images, edit colour space / alpha /
 * interpolation / extension, manage the material paint-slot
 * stack, and paint UV strokes on the active slot's image.
 * Mutations run server-side through blender image/paint procedures
 * (same procedures agents use). */
interface Props {
  document: BlenderSceneDocument;
  material: BlenderMaterial;
  onImageCreate: (generatedType: BlenderGeneratedImageType) => void;
  onImageUpload: (name: string, dataBase64: string) => void;
  onImageUpdate: (imageId: string, patch: Partial<BlenderImage>) => void;
  onImageOperator: (operator: ImageOperator, imageId?: string) => void;
  onPaintSlot: (
    operator: PaintSlotOperator,
    index?: number,
    slot?: Partial<BlenderPaintSlot>,
  ) => void;
  onPaintStroke: (stroke: {
    points: Vec2[];
    color: Vec3;
    radius: number;
    strength: number;
    blendMode: BlenderPaintBlendMode;
    falloff: number;
  }) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

function ImageCanvas({ image, size = 128 }: { image: BlenderImage; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = imagePixels(image);
    const off = document.createElement('canvas');
    off.width = image.width;
    off.height = image.height;
    off
      .getContext('2d')
      ?.putImageData(new ImageData(new Uint8ClampedArray(pixels), image.width, image.height), 0, 0);
    ctx.imageSmoothingEnabled = image.interpolation !== 'closest';
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(off, 0, 0, size, size);
  }, [image, size]);
  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="rounded border border-border"
      aria-label={`Preview of ${image.name}`}
    />
  );
}

export function ImagePaintProperties({
  document: doc,
  material,
  onImageCreate,
  onImageUpload,
  onImageUpdate,
  onImageOperator,
  onPaintSlot,
  onPaintStroke,
}: Props) {
  const images = doc.images ?? [];
  const slots = material.paintSlots ?? [];
  const activeSlotIndex = Math.min(material.activePaintSlot ?? 0, Math.max(0, slots.length - 1));
  const activeSlot = slots[activeSlotIndex];
  const [selectedImageId, setSelectedImageId] = useState<string>('');
  const image =
    images.find((i) => i.id === selectedImageId) ??
    images.find((i) => i.id === activeSlot?.imageId) ??
    images[0];
  const [brushColor, setBrushColor] = useState('#ff0000');
  const [radius, setRadius] = useState(0.06);
  const [strength, setStrength] = useState(1);
  const [falloff, setFalloff] = useState(0.5);
  const [blendMode, setBlendMode] = useState<BlenderPaintBlendMode>('mix');
  const strokePoints = useRef<Vec2[]>([]);
  const painting = useRef(false);
  const stats = imageStatistics(doc);
  const uploadId = useId();
  const colorId = useId();

  const uvFromEvent = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height)),
    ];
  };

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="text-xs font-medium">Images & texture paint</div>
      <div className="text-xs text-muted-foreground">
        {stats.total} image(s), {stats.packed} packed, {stats.unused.length} unused
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onImageCreate('blank')}>
          New blank
        </Button>
        <Button size="sm" variant="outline" onClick={() => onImageCreate('uvGrid')}>
          UV grid
        </Button>
        <Button size="sm" variant="outline" onClick={() => onImageCreate('colorGrid')}>
          Colour grid
        </Button>
        <label htmlFor={uploadId} className="inline-flex">
          <span className="inline-flex h-8 cursor-pointer items-center rounded-md border border-input px-3 text-xs">
            Upload image
          </span>
        </label>
        <input
          id={uploadId}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            fireAndForget(
              'load Blender paint image',
              file.arrayBuffer().then((buffer) => {
                const bytes = new Uint8Array(buffer);
                let binary = '';
                for (let i = 0; i < bytes.length; i += 0x8000) {
                  binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
                }
                onImageUpload(file.name.replace(/\.[^.]+$/, ''), btoa(binary));
              }),
            );
            e.target.value = '';
          }}
        />
        <Button size="sm" variant="outline" onClick={() => onImageOperator('purgeUnused')}>
          Purge unused
        </Button>
      </div>

      {image && (
        <div className="space-y-2">
          <ChoiceSelect
            className={selectClass}
            value={image.id}
            aria-label="Image data-block"
            onValueChange={(e) => setSelectedImageId(e)}
          >
            {images.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} ({i.width}x{i.height}, {i.source}
                {stats.users[i.id] ? `, ${stats.users[i.id]} user(s)` : ''})
              </option>
            ))}
          </ChoiceSelect>
          <div className="flex gap-2">
            <ImageCanvas image={image} />
            <div className="min-w-0 flex-1 space-y-1 text-xs text-muted-foreground">
              <div>
                {image.width}x{image.height} · {image.source}
                {image.pixelsBase64 ? ' · packed pixels' : ' · generated'}
              </div>
              {image.filepath && <div className="truncate">{image.filepath}</div>}
              <div className="flex flex-wrap gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImageOperator('toggleFakeUser', image.id)}
                >
                  Fake user {image.fakeUser ? 'on' : 'off'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImageOperator('pack', image.id)}
                >
                  Pack
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImageOperator('reload', image.id)}
                >
                  Reload
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImageOperator('duplicate', image.id)}
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onImageOperator('delete', image.id)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['colorSpace', 'Colour space', ['sRGB', 'linear', 'nonColor', 'acescg']],
                ['alphaMode', 'Alpha', ['straight', 'premultiplied', 'none']],
                ['interpolation', 'Interpolation', ['linear', 'closest', 'cubic', 'smart']],
                ['extension', 'Extension', ['repeat', 'clip', 'extend', 'mirror']],
              ] as const
            ).map(([key, label, options]) => (
              <label key={key} className="block text-xs text-muted-foreground">
                {label}
                <ChoiceSelect
                  className={selectClass}
                  value={image[key]}
                  onValueChange={(e) => onImageUpdate(image.id, { [key]: e })}
                >
                  {options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </ChoiceSelect>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-medium">
          Paint slots
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onPaintSlot('add', undefined, {
                channel: 'baseColor',
                imageId: image?.id ?? null,
              })
            }
          >
            Add slot
          </Button>
        </div>
        {slots.length === 0 && (
          <div className="text-xs text-muted-foreground">
            No paint slots. Add one to paint a channel layer over the Principled inputs.
          </div>
        )}
        {slots.map((slot, index) => (
          <div
            key={slot.id}
            className={`space-y-1 rounded border p-2 ${
              index === activeSlotIndex ? 'border-ring' : 'border-border'
            }`}
          >
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant={index === activeSlotIndex ? 'default' : 'outline'}
                onClick={() => onPaintSlot('setActive', index)}
              >
                {slot.name}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onPaintSlot('moveUp', index)}>
                ↑
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onPaintSlot('moveDown', index)}>
                ↓
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onPaintSlot('duplicate', index)}>
                Duplicate
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onPaintSlot('remove', index)}>
                Remove
              </Button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <ChoiceSelect
                className={selectClass}
                value={slot.channel}
                aria-label="Paint channel"
                onValueChange={(e) =>
                  onPaintSlot('update', index, {
                    channel: e as BlenderPaintSlot['channel'],
                  })
                }
              >
                {PAINT_CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {channel}
                  </option>
                ))}
              </ChoiceSelect>
              <ChoiceSelect
                className={selectClass}
                value={slot.imageId ?? ''}
                aria-label="Paint slot image"
                onValueChange={(e) => onPaintSlot('update', index, { imageId: e || null })}
              >
                <option value="">No image</option>
                {images.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </ChoiceSelect>
              <ChoiceSelect
                className={selectClass}
                value={slot.blendMode}
                aria-label="Paint blend mode"
                onValueChange={(e) =>
                  onPaintSlot('update', index, {
                    blendMode: e as BlenderPaintBlendMode,
                  })
                }
              >
                {PAINT_BLEND_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </ChoiceSelect>
            </div>
            <label className="block text-xs text-muted-foreground">
              Opacity {slot.opacity.toFixed(2)}
              <input
                type="range"
                className="w-full"
                min={0}
                max={1}
                step={0.01}
                value={slot.opacity}
                onChange={(e) => onPaintSlot('update', index, { opacity: Number(e.target.value) })}
              />
            </label>
          </div>
        ))}
      </div>

      {activeSlot?.imageId && image && (
        <div className="space-y-2">
          <div className="text-xs font-medium">Paint UV canvas ({activeSlot.name})</div>
          <canvas
            width={256}
            height={256}
            className="w-full cursor-crosshair touch-none rounded border border-border"
            aria-label="Texture paint UV canvas"
            ref={(canvas) => {
              if (!canvas) return;
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              const target = images.find((i) => i.id === activeSlot.imageId) ?? image;
              const pixels = imagePixels(target);
              const off = document.createElement('canvas');
              off.width = target.width;
              off.height = target.height;
              off
                .getContext('2d')
                ?.putImageData(
                  new ImageData(new Uint8ClampedArray(pixels), target.width, target.height),
                  0,
                  0,
                );
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(off, 0, 0, 256, 256);
            }}
            onPointerDown={(e) => {
              painting.current = true;
              strokePoints.current = [uvFromEvent(e)];
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!painting.current) return;
              strokePoints.current.push(uvFromEvent(e));
            }}
            onPointerUp={() => {
              if (!painting.current) return;
              painting.current = false;
              onPaintStroke({
                points: strokePoints.current,
                color: hexToLinear(brushColor),
                radius,
                strength,
                blendMode,
                falloff,
              });
              strokePoints.current = [];
            }}
          />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <label htmlFor={colorId}>Brush</label>
            <ColorPicker
              compact
              id={colorId}
              value={brushColor}
              onChange={(value) => setBrushColor(value)}
            />
            <ChoiceSelect
              className={selectClass}
              value={blendMode}
              aria-label="Brush blend mode"
              onValueChange={(e) => setBlendMode(e as BlenderPaintBlendMode)}
            >
              {PAINT_BLEND_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </ChoiceSelect>
          </div>
          {(
            [
              ['Radius', radius, setRadius, 0.005, 0.5],
              ['Strength', strength, setStrength, 0, 1],
              ['Falloff', falloff, setFalloff, 0, 1],
            ] as const
          ).map(([label, value, setter, min, max]) => (
            <label key={label} className="block text-xs text-muted-foreground">
              {label} {value.toFixed(3)}
              <input
                type="range"
                className="w-full"
                min={min}
                max={max}
                step={0.005}
                value={value}
                onChange={(e) => setter(Number(e.target.value))}
              />
            </label>
          ))}
          <Input
            aria-label="Active paint slot UV map"
            placeholder="UV map name (blank = render map)"
            value={activeSlot.uvMap}
            onChange={(e) => onPaintSlot('update', activeSlotIndex, { uvMap: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}

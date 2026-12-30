import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useId, useState } from 'react';
import {
  BAKE_TYPE_CATALOGUE,
  type BakeSettings,
  type BakeType,
  DEFAULT_BAKE_SETTINGS,
} from '../../functions/baking';
import type { BlenderObject, BlenderSceneDocument } from '../../functions/scene-types';

/** Baking (slice 24, §8): bake type/settings, target image,
 * selected-to-active + cage, bake-all with naming pattern.
 * Mutations run server-side through blender.bake/bakeAll (same
 * procedures agents use). */
interface Props {
  document: BlenderSceneDocument;
  object: BlenderObject;
  onBake: (settings: BakeSettings, imageId?: string) => void;
  onBakeAll: (types: BakeType[], settings: BakeSettings) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const ALL_MAP_TYPES: BakeType[] = ['combined', 'ao', 'normal', 'roughness', 'metallic', 'emission'];

export function BakeProperties({ document, object, onBake, onBakeAll }: Props) {
  const [settings, setSettings] = useState<BakeSettings>(DEFAULT_BAKE_SETTINGS);
  const [imageId, setImageId] = useState('');
  const typeId = useId();
  const imageSelectId = useId();
  const cageId = useId();
  const patch = (next: Partial<BakeSettings>) => setSettings((s) => ({ ...s, ...next }));
  const info = BAKE_TYPE_CATALOGUE.find((entry) => entry.type === settings.type);
  const uvMaps = object.mesh?.uv?.maps ?? [];
  const otherObjects = document.objects.filter((o) => o.id !== object.id && o.kind !== 'light');

  const numberField = (
    label: string,
    value: number,
    apply: (value: number) => void,
    min: number,
    max: number,
    step = 1,
  ) => (
    <label
      htmlFor={`bake-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}
      className="block text-xs text-muted-foreground"
    >
      {label}
      <NumericInput
        id={`bake-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={apply}
      />
    </label>
  );

  return (
    <section aria-label="Baking" className="space-y-2 border-t border-border pt-2">
      <h3 className="text-xs font-semibold">Baking</h3>
      <label htmlFor={typeId} className="block text-xs text-muted-foreground">
        Bake type
        <select
          id={typeId}
          className={selectClass}
          value={settings.type}
          onChange={(e) => patch({ type: e.target.value as BakeType })}
        >
          {BAKE_TYPE_CATALOGUE.map((entry) => (
            <option key={entry.type} value={entry.type}>
              {entry.label}
            </option>
          ))}
        </select>
      </label>
      {info && <p className="text-xs text-muted-foreground">{info.description}</p>}
      <div className="grid grid-cols-2 gap-2">
        {numberField('Width', settings.width, (width) => patch({ width }), 16, 512)}
        {numberField('Height', settings.height, (height) => patch({ height }), 16, 512)}
        {numberField('Margin (px)', settings.margin, (margin) => patch({ margin }), 0, 64)}
        {numberField('UDIM tile', settings.udimTile, (udimTile) => patch({ udimTile }), 1001, 1100)}
      </div>
      {uvMaps.length > 0 && (
        <label htmlFor="bake-uv-map" className="block text-xs text-muted-foreground">
          UV map
          <select
            id="bake-uv-map"
            className={selectClass}
            value={settings.uvMap}
            onChange={(e) => patch({ uvMap: e.target.value })}
          >
            <option value="">Render map</option>
            {uvMaps.map((map) => (
              <option key={map.name} value={map.name}>
                {map.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label htmlFor={imageSelectId} className="block text-xs text-muted-foreground">
        Target image
        <select
          id={imageSelectId}
          className={selectClass}
          value={imageId}
          onChange={(e) => setImageId(e.target.value)}
        >
          <option value="">New image from naming pattern</option>
          {(document.images ?? []).map((image) => (
            <option key={image.id} value={image.id}>
              {image.name}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor="bake-naming-pattern" className="block text-xs text-muted-foreground">
        Naming pattern {'{object} {material} {type} {tile}'}
        <Input
          id="bake-naming-pattern"
          value={settings.namingPattern}
          onChange={(e) => patch({ namingPattern: e.target.value })}
        />
      </label>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {(
          [
            ['Clear image', settings.clear, (clear: boolean) => patch({ clear })],
            [
              'Selected to active',
              settings.selectedToActive,
              (selectedToActive: boolean) => patch({ selectedToActive }),
            ],
            [
              'Direct light',
              settings.passes.direct,
              (direct: boolean) => patch({ passes: { ...settings.passes, direct } }),
            ],
            [
              'Indirect light',
              settings.passes.indirect,
              (indirect: boolean) => patch({ passes: { ...settings.passes, indirect } }),
            ],
            [
              'Colour pass',
              settings.passes.color,
              (color: boolean) => patch({ passes: { ...settings.passes, color } }),
            ],
          ] as const
        ).map(([label, checked, apply]) => (
          <label key={label} className="flex items-center gap-1">
            <input type="checkbox" checked={checked} onChange={(e) => apply(e.target.checked)} />
            {label}
          </label>
        ))}
      </div>
      {settings.selectedToActive && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {numberField(
              'Extrusion',
              settings.extrusion,
              (extrusion) => patch({ extrusion }),
              0,
              100,
              0.01,
            )}
            {numberField(
              'Ray distance (0 = auto)',
              settings.rayDistance,
              (rayDistance) => patch({ rayDistance }),
              0,
              1000,
              0.1,
            )}
          </div>
          <label htmlFor={cageId} className="block text-xs text-muted-foreground">
            Cage object
            <select
              id={cageId}
              className={selectClass}
              value={settings.cageObjectId ?? ''}
              onChange={(e) => patch({ cageObjectId: e.target.value || null })}
            >
              <option value="">No cage</option>
              {otherObjects.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">
            Sources: every other visible mesh object in the scene.
          </p>
        </>
      )}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" onClick={() => onBake(settings, imageId || undefined)}>
          Bake {info?.label ?? settings.type}
        </Button>
        <Button size="sm" variant="outline" onClick={() => onBakeAll(ALL_MAP_TYPES, settings)}>
          Bake all maps
        </Button>
      </div>
    </section>
  );
}

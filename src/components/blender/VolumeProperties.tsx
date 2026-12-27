import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { VolumeOperator, VolumePreset } from '@/lib/blender/evaluate-volume';
import { volumeSlice, volumeStatistics } from '@/lib/blender/evaluate-volume';
import type { BlenderVolume, Vec3, VolumeDisplay } from '@/lib/blender/scene-types';

/** Volume properties (slice 13): resolution/domain, grid list with
 * operators (fill/clear/scale/invert/blur/paint), clipping, step
 * rate, threshold + display (mesh/wire/bounds/slice with a slice
 * preview), Principled Volume shader binding. Mutations go through
 * the server procedures, the same API agents use over MCP. */
interface Props {
  volume: BlenderVolume;
  onUpdateVolume: (volume: BlenderVolume) => void;
  onVolumeOperator: (operator: VolumeOperator) => void;
  onConvertToMesh: () => void;
}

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

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

export function VolumeProperties({
  volume,
  onUpdateVolume,
  onVolumeOperator,
  onConvertToMesh,
}: Props) {
  const [gridName, setGridName] = useState('density');
  const statistics = volumeStatistics(volume);
  const set = (patch: Partial<BlenderVolume>) => onUpdateVolume({ ...volume, ...patch });
  const setShader = (patch: Partial<BlenderVolume['shader']>) =>
    set({ shader: { ...volume.shader, ...patch } });
  const slice = volumeSlice(volume, volume.sliceAxis, volume.slicePosition);
  const sliceMax = Math.max(slice.max, 1e-9);

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        Volume · {volume.resolution.join('×')} voxels · {statistics.activeVoxels} active · max
        density {statistics.maxDensity.toFixed(3)} · total {statistics.totalDensity.toFixed(3)}
      </p>
      <div className="grid grid-cols-3 gap-1">
        {(['X', 'Y', 'Z'] as const).map((label, axis) => (
          <NumberField
            key={label}
            label={`Resolution ${label}`}
            step="1"
            value={volume.resolution[axis] as number}
            onChange={(value) => {
              const resolution = [...volume.resolution] as [number, number, number];
              resolution[axis] = Math.max(2, Math.min(64, Math.round(value) || 2));
              onVolumeOperator({ type: 'setResolution', resolution });
            }}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1">
        {(['Size X', 'Size Y', 'Size Z'] as const).map((label, axis) => (
          <NumberField
            key={label}
            label={label}
            value={volume.size[axis] as number}
            onChange={(value) => {
              const size = [...volume.size] as Vec3;
              size[axis] = Math.max(0.01, value);
              set({ size });
            }}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <label className="block text-xs text-muted-foreground">
          Display
          <select
            className={selectClass}
            value={volume.display}
            onChange={(e) => set({ display: e.target.value as VolumeDisplay })}
          >
            <option value="mesh">Mesh</option>
            <option value="wire">Wireframe</option>
            <option value="bounds">Bounds</option>
            <option value="slice">Slice</option>
          </select>
        </label>
        <NumberField
          label="Threshold"
          step="0.01"
          value={volume.threshold}
          onChange={(threshold) => set({ threshold: Math.max(0, threshold) })}
        />
        <NumberField
          label="Step rate"
          step="0.1"
          value={volume.stepRate}
          onChange={(stepRate) => set({ stepRate })}
        />
        <NumberField
          label="Clip min"
          step="0.01"
          value={volume.clipMin}
          onChange={(clipMin) => set({ clipMin: Math.max(0, clipMin) })}
        />
      </div>
      {volume.display === 'slice' && (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-xs text-muted-foreground">
              Slice axis
              <select
                className={selectClass}
                value={volume.sliceAxis}
                onChange={(e) => set({ sliceAxis: Number(e.target.value) as 0 | 1 | 2 })}
              >
                <option value={0}>X</option>
                <option value={1}>Y</option>
                <option value={2}>Z</option>
              </select>
            </label>
            <NumberField
              label="Slice position"
              step="0.05"
              value={volume.slicePosition}
              onChange={(slicePosition) =>
                set({ slicePosition: Math.max(0, Math.min(1, slicePosition)) })
              }
            />
          </div>
          <div
            className="grid gap-px"
            style={{ gridTemplateColumns: `repeat(${slice.width}, minmax(0, 1fr))` }}
            role="img"
            aria-label="Density slice preview"
          >
            {slice.values.map((value, i) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: slice cells are positional
                key={i}
                className="aspect-square bg-foreground"
                style={{ opacity: Math.max(0.04, Math.min(1, value / sliceMax)) }}
              />
            ))}
          </div>
        </div>
      )}
      <label className="block text-xs text-muted-foreground">
        Grid
        <select
          className={selectClass}
          value={gridName}
          onChange={(e) => setGridName(e.target.value)}
        >
          {volume.grids.map((grid) => (
            <option key={grid.name} value={grid.name}>
              {grid.name} ({grid.type})
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-muted-foreground">
        {statistics.grids
          .map((grid) => `${grid.name}: ${grid.min.toFixed(2)}…${grid.max.toFixed(2)}`)
          .join(' · ')}
      </p>
      <div className="flex flex-wrap gap-1">
        {(['smoke', 'fog', 'cloud', 'empty'] as VolumePreset[]).map((preset) => (
          <Button
            key={preset}
            size="sm"
            variant="outline"
            onClick={() => onVolumeOperator({ type: 'fillPreset', preset })}
          >
            Fill {preset}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          onClick={() => onVolumeOperator({ type: 'blurGrid', grid: gridName, iterations: 1 })}
        >
          Blur
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onVolumeOperator({ type: 'invertGrid', grid: gridName })}
        >
          Invert
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onVolumeOperator({ type: 'scaleGrid', grid: gridName, factor: 1.5 })}
        >
          Scale ×1.5
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            onVolumeOperator({
              type: 'paintSphere',
              grid: gridName,
              centre: [0, 0, 0],
              radius: 0.5,
              value: 1,
              mode: 'add',
            })
          }
        >
          Paint sphere
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onVolumeOperator({ type: 'clearGrid', grid: gridName })}
        >
          Clear grid
        </Button>
        {gridName !== 'density' && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onVolumeOperator({ type: 'deleteGrid', grid: gridName })}
          >
            Delete grid
          </Button>
        )}
      </div>
      <p className="text-xs font-medium text-muted-foreground">Principled Volume</p>
      <div className="grid grid-cols-2 gap-1">
        <NumberField
          label="Density scale"
          step="0.1"
          value={volume.shader.densityScale}
          onChange={(densityScale) => setShader({ densityScale })}
        />
        <NumberField
          label="Anisotropy"
          step="0.05"
          value={volume.shader.anisotropy}
          onChange={(anisotropy) => setShader({ anisotropy })}
        />
        <NumberField
          label="Emission strength"
          step="0.1"
          value={volume.shader.emissionStrength}
          onChange={(emissionStrength) => setShader({ emissionStrength })}
        />
        <NumberField
          label="Blackbody"
          step="0.1"
          value={volume.shader.blackbodyIntensity}
          onChange={(blackbodyIntensity) => setShader({ blackbodyIntensity })}
        />
      </div>
      <Button size="sm" variant="outline" onClick={onConvertToMesh}>
        Convert to mesh
      </Button>
    </div>
  );
}

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlenderMesh } from '../../functions/scene-types';
import {
  normalizeUvData,
  type UvEditOperator,
  type UvEditOptions,
  type UvMapOperator,
  type UvSeamOperator,
  type UvUnwrapMethod,
  type UvUnwrapOptions,
  uvIslands,
  uvLayoutSvg,
  uvStatistics,
  uvTestGridSvg,
} from '../../functions/uv-unwrap';

/** UV editor section (slice 20): island canvas (click selects an
 * island), UV map list with active/render flags, unwrap methods,
 * seam operators and island editing operators. All mutations run
 * server-side through blender.uv* (same procedures agents use). */
interface Props {
  mesh: BlenderMesh;
  onUnwrap: (method: UvUnwrapMethod, options: UvUnwrapOptions) => void;
  onMapOperator: (operator: UvMapOperator, name?: string, index?: number) => void;
  onSeamOperator: (operator: UvSeamOperator, angleLimitDeg?: number) => void;
  onEditOperator: (operator: UvEditOperator, options?: UvEditOptions) => void;
}

const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

const METHODS: Array<{ value: UvUnwrapMethod; label: string }> = [
  { value: 'unwrap', label: 'Unwrap (seams)' },
  { value: 'smart', label: 'Smart UV Project' },
  { value: 'cube', label: 'Cube Projection' },
  { value: 'cylinder', label: 'Cylinder Projection' },
  { value: 'sphere', label: 'Sphere Projection' },
  { value: 'projectView', label: 'Project from View (Z)' },
  { value: 'lightmap', label: 'Lightmap Pack' },
  { value: 'followActiveQuads', label: 'Follow Active Quads' },
  { value: 'reset', label: 'Reset' },
];

function downloadSvg(name: string, svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function UvProperties({
  mesh,
  onUnwrap,
  onMapOperator,
  onSeamOperator,
  onEditOperator,
}: Props) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const methodId = useId();
  const angleId = useId();
  const marginId = useId();
  const [method, setMethod] = useState<UvUnwrapMethod>('unwrap');
  const [angleLimit, setAngleLimit] = useState(66);
  const [margin, setMargin] = useState(0.01);
  const [newMapName, setNewMapName] = useState('');
  const [selectedIsland, setSelectedIsland] = useState<number | null>(null);

  const data = normalizeUvData(mesh);
  const map = data.maps[data.activeIndex] as (typeof data.maps)[number];
  const islands = uvIslands(mesh, map);
  const statistics = uvStatistics(mesh);

  useEffect(() => {
    const effectData = normalizeUvData(mesh);
    const map = effectData.maps[effectData.activeIndex] as (typeof effectData.maps)[number];
    const islands = uvIslands(mesh, map);
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const size = canvas.width;
    context.clearRect(0, 0, size, size);
    context.fillStyle = 'rgba(127,127,127,0.12)';
    context.fillRect(0, 0, size, size);
    context.strokeStyle = 'rgba(127,127,127,0.5)';
    context.strokeRect(0.5, 0.5, size - 1, size - 1);
    islands.forEach((island, islandIndex) => {
      const hue = (islandIndex * 67) % 360;
      for (const face of island) {
        const uvs = map.uvs[face] ?? [];
        if (uvs.length < 3) continue;
        context.beginPath();
        uvs.forEach(([u, v], corner) => {
          const x = u * size;
          const y = (1 - v) * size;
          if (corner === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        });
        context.closePath();
        context.fillStyle =
          selectedIsland === islandIndex
            ? `hsla(${hue} 80% 60% / 0.75)`
            : `hsla(${hue} 60% 55% / 0.4)`;
        context.fill();
        context.strokeStyle = `hsl(${hue} 70% 65%)`;
        context.stroke();
      }
    });
    // Pinned corners.
    context.fillStyle = '#ff5555';
    map.pinned?.forEach((facePins, face) => {
      facePins.forEach((pinned, corner) => {
        if (!pinned) return;
        const uv = map.uvs[face]?.[corner];
        if (uv) context.fillRect(uv[0] * size - 2, (1 - uv[1]) * size - 2, 4, 4);
      });
    });
  }, [mesh, selectedIsland]);

  const pickIsland = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const u = (event.clientX - rect.left) / rect.width;
    const v = 1 - (event.clientY - rect.top) / rect.height;
    let best: number | null = null;
    let bestDistance = Infinity;
    islands.forEach((island, islandIndex) => {
      for (const face of island) {
        const uvs = map.uvs[face] ?? [];
        const centerU = uvs.reduce((sum, [x]) => sum + x, 0) / Math.max(1, uvs.length);
        const centerV = uvs.reduce((sum, [, y]) => sum + y, 0) / Math.max(1, uvs.length);
        const distance = Math.hypot(centerU - u, centerV - v);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = islandIndex;
        }
      }
    });
    setSelectedIsland(bestDistance < 0.25 ? best : null);
  };

  const islandOptions: UvEditOptions = selectedIsland !== null ? { island: selectedIsland } : {};

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">
        UV · {statistics.islandCount} islands · {statistics.seamCount} seams · coverage{' '}
        {(statistics.coverage * 100).toFixed(0)}% · angle distortion{' '}
        {statistics.distortion.meanAngleDeg.toFixed(1)}°
        {selectedIsland !== null ? ` · island ${selectedIsland + 1} selected` : ''}
      </p>
      <canvas
        ref={canvasRef}
        width={256}
        height={256}
        className="w-full rounded-md border border-input outline-none focus-visible:ring-(length:--ring-width) focus-visible:ring-ring/50"
        role="img"
        aria-label={t('a11y.uvCanvas', { islands: statistics.islandCount })}
        tabIndex={0}
        onClick={pickIsland}
        onKeyDown={(event) => {
          if (islands.length === 0) return;
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
          event.preventDefault();
          const delta = event.key === 'ArrowRight' ? 1 : -1;
          setSelectedIsland((current) =>
            current === null ? 0 : (current + delta + islands.length) % islands.length,
          );
        }}
      />
      <div className="space-y-1">
        {data.maps.map((entry, index) => (
          <div key={entry.name} className="flex items-center gap-1 text-xs">
            <Button
              variant="plain"
              size="none"
              type="button"
              className={index === data.activeIndex ? 'font-semibold' : 'text-muted-foreground'}
              onClick={() => onMapOperator('setActive', undefined, index)}
            >
              {entry.name}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className={index === data.renderIndex ? 'font-semibold' : 'text-muted-foreground'}
              onClick={() => onMapOperator('setRender', undefined, index)}
            >
              {index === data.renderIndex ? 'render' : 'set render'}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="text-muted-foreground"
              onClick={() => onMapOperator('duplicate', undefined, index)}
            >
              duplicate
            </Button>
            {data.maps.length > 1 && (
              <Button
                variant="plain"
                size="none"
                type="button"
                className="text-muted-foreground"
                onClick={() => onMapOperator('remove', undefined, index)}
              >
                remove
              </Button>
            )}
          </div>
        ))}
        <div className="flex gap-1">
          <Input
            value={newMapName}
            placeholder="New UV map name"
            onChange={(event) => setNewMapName(event.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onMapOperator('add', newMapName.trim() || undefined);
              setNewMapName('');
            }}
          >
            Add map
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label htmlFor={methodId} className="block text-xs text-muted-foreground">
          Unwrap method
          <ChoiceSelect
            id={methodId}
            className={selectClass}
            value={method}
            onValueChange={(event) => setMethod(event as UvUnwrapMethod)}
          >
            {METHODS.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.label}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label htmlFor={angleId} className="block text-xs text-muted-foreground">
          Angle limit°
          <NumericInput
            id={angleId}
            min={0}
            max={180}
            step={1}
            unit="°"
            value={angleLimit}
            onChange={setAngleLimit}
          />
        </label>
        <label htmlFor={marginId} className="block text-xs text-muted-foreground">
          Pack margin
          <NumericInput id={marginId} min={0} step={0.005} value={margin} onChange={setMargin} />
        </label>
        <Button
          className="self-end"
          size="sm"
          onClick={() => onUnwrap(method, { angleLimitDeg: angleLimit, margin })}
        >
          Unwrap
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={() => onSeamOperator('fromSharp', 30)}>
          Seams from sharp
        </Button>
        <Button size="sm" variant="outline" onClick={() => onSeamOperator('fromUvIslands')}>
          Seams from islands
        </Button>
        <Button size="sm" variant="outline" onClick={() => onSeamOperator('clearAll')}>
          Clear seams
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEditOperator('pack', { margin })}>
          Pack islands
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEditOperator('averageIslandScale')}>
          Average scale
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('minimizeStretch', { iterations: 20 })}
        >
          Minimize stretch
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEditOperator('stitch')}>
          Stitch
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('sortIslands', { margin })}
        >
          Sort islands
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('snapPixels', { resolution: 1024 })}
        >
          Snap pixels
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEditOperator('pinAll', islandOptions)}>
          Pin
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('unpinAll', islandOptions)}
        >
          Unpin
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('mirrorX', islandOptions)}
        >
          Mirror X
        </Button>
        <Button size="sm" variant="outline" onClick={() => onEditOperator('flipY', islandOptions)}>
          Flip Y
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onEditOperator('rotate90', islandOptions)}
        >
          Rotate 90°
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => downloadSvg('uv-layout.svg', uvLayoutSvg(mesh))}
        >
          Export layout
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => downloadSvg('uv-test-grid.svg', uvTestGridSvg())}
        >
          Test grid
        </Button>
      </div>
    </div>
  );
}

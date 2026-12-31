import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import type { ImagePanelState } from '@dockflow/plugin-image/components/use-image-panel';
import { Trash2 } from 'lucide-react';
import { FILTER_CATALOGUE } from '../functions/image-filter-catalogue';
import { ImagePanelLayersSection } from './ImagePanelLayersSection';
export function ImagePanelSidebarSection({ state }: { state: ImagePanelState }) {
  const {
    docId,
    activeLayer,
    view,
    setView,
    gradientStyle,
    setGradientStyle,
    feather,
    setFeather,
    strength,
    setStrength,
    cloneSource,
    dodgeRange,
    setDodgeRange,
    filterForm,
    setFilterForm,
    newDocForm,
    setNewDocForm,
    resizeForm,
    setResizeForm,
    exportForm,
    setExportForm,
    adj,
    setAdj,
    size,
    setSize,
    hardness,
    setHardness,
    opacity,
    setOpacity,
    doc,
    crop,
    resizeImage,
    resizeCanvas,
    rotate,
    trim,
    adjust,
    undo,
    redo,
    applyFilter,
    updateSmartFilter,
    deleteSmartFilter,
    contentAwareFill,
    exportImage,
    newDoc,
  } = state;
  return (
    <div className="flex w-60 flex-col gap-2 overflow-y-auto border-s p-2 text-sm">
      <label>
        Size {size}px
        <input
          type="range"
          min={1}
          max={200}
          value={size}
          onChange={(e) => setSize(+e.target.value)}
          className="w-full"
        />
      </label>
      <label>
        Hardness
        <input
          type="range"
          min={0}
          max={100}
          value={hardness * 100}
          onChange={(e) => setHardness(+e.target.value / 100)}
          className="w-full"
        />
      </label>
      <label>
        Opacity
        <input
          type="range"
          min={1}
          max={100}
          value={opacity * 100}
          onChange={(e) => setOpacity(+e.target.value / 100)}
          className="w-full"
        />
      </label>
      <details>
        <summary className="cursor-pointer font-medium">New document</summary>
        <div className="mt-1 flex flex-col gap-1">
          <ChoiceSelect
            aria-label="Preset"
            className="bg-transparent"
            onValueChange={(e) => {
              const presets: Record<string, [number, number, number]> = {
                photo: [3000, 2000, 300],
                web: [1920, 1080, 72],
                mobile: [1170, 2532, 72],
                a4: [2480, 3508, 300],
                square: [2048, 2048, 72],
              };
              const preset = presets[e];
              if (preset)
                setNewDocForm((f) => ({
                  ...f,
                  width: preset[0],
                  height: preset[1],
                  resolution: preset[2],
                }));
            }}
          >
            <option value="">Custom</option>
            <option value="photo">Photo 3000×2000</option>
            <option value="web">Web 1920×1080</option>
            <option value="mobile">Mobile 1170×2532</option>
            <option value="a4">A4 300ppi</option>
            <option value="square">Square 2048</option>
          </ChoiceSelect>
          <div className="flex gap-1">
            <NumericInput
              id="image-new-doc-width"
              aria-label="Width"
              className="h-7 w-full px-1 text-xs"
              value={newDocForm.width}
              min={1}
              step={1}
              onChange={(width) => setNewDocForm((f) => ({ ...f, width }))}
            />
            <NumericInput
              id="image-new-doc-height"
              aria-label="Height"
              className="h-7 w-full px-1 text-xs"
              value={newDocForm.height}
              min={1}
              step={1}
              onChange={(height) => setNewDocForm((f) => ({ ...f, height }))}
            />
            <NumericInput
              id="image-new-doc-resolution"
              aria-label="Resolution ppi"
              className="h-7 w-full px-1 text-xs"
              value={newDocForm.resolution}
              min={1}
              step={1}
              onChange={(resolution) => setNewDocForm((f) => ({ ...f, resolution }))}
            />
          </div>
          <ChoiceSelect
            aria-label="Background"
            className="bg-transparent"
            value={newDocForm.background}
            onValueChange={(e) =>
              setNewDocForm((f) => ({ ...f, background: e as typeof f.background }))
            }
          >
            <option value="white">White</option>
            <option value="black">Black</option>
            <option value="transparent">Transparent</option>
            <option value="color">Foreground colour</option>
          </ChoiceSelect>
          <Button size="sm" onClick={newDoc}>
            Create
          </Button>
        </div>
      </details>
      <div className="flex items-center gap-1">
        <span className="text-xs text-muted-foreground">Zoom {Math.round(view.zoom * 100)}%</span>
        <Button size="sm" variant="ghost" onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}>
          Fit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setView((v) => ({ ...v, zoom: v.zoom * 1.25 }))}
        >
          +
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.05, v.zoom / 1.25) }))}
        >
          −
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!docId}
          onClick={() => docId && undo.mutate({ id: docId })}
        >
          Undo
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!docId}
          onClick={() => docId && redo.mutate({ id: docId })}
        >
          Redo
        </Button>
      </div>
      <label>
        Gradient
        <ChoiceSelect
          aria-label="Gradient style"
          className="ms-1 bg-transparent"
          value={gradientStyle}
          onValueChange={(e) => setGradientStyle(e as 'linear' | 'radial')}
        >
          <option value="linear">Linear</option>
          <option value="radial">Radial</option>
        </ChoiceSelect>
      </label>
      <label>
        Selection feather {feather}px
        <input
          type="range"
          min={0}
          max={100}
          value={feather}
          onChange={(e) => setFeather(+e.target.value)}
          className="w-full"
        />
      </label>
      {doc && (
        <details>
          <summary className="cursor-pointer font-medium">Image / canvas</summary>
          <div className="mt-1 flex flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && rotate.mutate({ id: docId, op: 'ccw' })}
              >
                ⟲ 90°
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && rotate.mutate({ id: docId, op: 'cw' })}
              >
                ⟳ 90°
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && rotate.mutate({ id: docId, op: '180' })}
              >
                180°
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && rotate.mutate({ id: docId, op: 'flipH' })}
              >
                Flip H
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && rotate.mutate({ id: docId, op: 'flipV' })}
              >
                Flip V
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && trim.mutate({ id: docId })}
              >
                Trim
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!doc.selection}
                onClick={() =>
                  docId &&
                  doc.selection &&
                  crop.mutate({
                    id: docId,
                    x: doc.selection.x,
                    y: doc.selection.y,
                    width: doc.selection.width,
                    height: doc.selection.height,
                  })
                }
              >
                Crop to selection
              </Button>
            </div>
            <div className="flex gap-1">
              <NumericInput
                id="image-resize-w"
                aria-label="Image width"
                className="h-7 w-full px-1 text-xs"
                value={resizeForm.width}
                min={1}
                step={1}
                onChange={(width) => setResizeForm((f) => ({ ...f, width }))}
              />
              <NumericInput
                id="image-resize-h"
                aria-label="Image height"
                className="h-7 w-full px-1 text-xs"
                value={resizeForm.height}
                min={1}
                step={1}
                onChange={(height) => setResizeForm((f) => ({ ...f, height }))}
              />
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  if (docId)
                    resizeImage.mutate({
                      id: docId,
                      width: resizeForm.width,
                      height: resizeForm.height,
                    });
                }}
              >
                Resize image
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => {
                  if (docId)
                    resizeCanvas.mutate({
                      id: docId,
                      width: resizeForm.width,
                      height: resizeForm.height,
                      anchor: 'center',
                    });
                }}
              >
                Resize canvas
              </Button>
            </div>
          </div>
        </details>
      )}
      {doc && activeLayer && (
        <details>
          <summary className="cursor-pointer font-medium">Adjustments</summary>
          <div className="mt-1 flex flex-col gap-1">
            {(['brightness', 'contrast', 'saturation'] as const).map((key) => (
              <label key={key} className="capitalize">
                {key}
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={adj[key] * 100}
                  onChange={(e) => setAdj((a) => ({ ...a, [key]: +e.target.value / 100 }))}
                  className="w-full"
                />
              </label>
            ))}
            <label>
              Hue
              <input
                type="range"
                min={-180}
                max={180}
                value={adj.hue}
                onChange={(e) => setAdj((a) => ({ ...a, hue: +e.target.value }))}
                className="w-full"
              />
            </label>
            <div className="flex gap-1">
              <Button
                size="sm"
                className="flex-1"
                onClick={() => docId && adjust.mutate({ id: docId, layerId: activeLayer, ...adj })}
              >
                Apply
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && adjust.mutate({ id: docId, layerId: activeLayer, invert: true })
                }
              >
                Invert
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && adjust.mutate({ id: docId, layerId: activeLayer, grayscale: true })
                }
              >
                B&W
              </Button>
            </div>
          </div>
        </details>
      )}
      {doc && activeLayer && (
        <details open>
          <summary className="cursor-pointer font-medium">Retouch &amp; Filters</summary>
          <div className="mt-1 flex flex-col gap-1">
            <label>
              Strength {Math.round(strength * 100)}%
              <input
                type="range"
                min={1}
                max={100}
                value={strength * 100}
                onChange={(e) => setStrength(+e.target.value / 100)}
                className="w-full"
              />
            </label>
            <label>
              Dodge/burn range
              <ChoiceSelect
                aria-label="Dodge burn range"
                className="w-full bg-transparent"
                value={dodgeRange}
                onValueChange={(e) => setDodgeRange(e as typeof dodgeRange)}
              >
                <option value="shadows">Shadows</option>
                <option value="midtones">Midtones</option>
                <option value="highlights">Highlights</option>
              </ChoiceSelect>
            </label>
            <p className="text-xs text-muted-foreground">
              {cloneSource
                ? `Clone source ${Math.round(cloneSource.x)}, ${Math.round(cloneSource.y)}`
                : 'Alt-click with Clone/Heal to set source'}
            </p>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={!doc.selection}
                onClick={() =>
                  docId && contentAwareFill.mutate({ id: docId, layerId: activeLayer })
                }
              >
                Content-Aware Fill
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={!doc.selection}
                onClick={() =>
                  docId &&
                  contentAwareFill.mutate({
                    id: docId,
                    layerId: activeLayer,
                    output: 'new-layer',
                  })
                }
              >
                Fill to new layer
              </Button>
            </div>
            <ChoiceSelect
              aria-label="Filter"
              className="bg-transparent"
              value={filterForm.filter}
              onValueChange={(e) => setFilterForm((f) => ({ ...f, filter: e }))}
            >
              {FILTER_CATALOGUE.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.group} — {f.label}
                </option>
              ))}
            </ChoiceSelect>
            <label>
              Radius {filterForm.radius}px
              <input
                type="range"
                min={1}
                max={100}
                value={filterForm.radius}
                onChange={(e) => setFilterForm((f) => ({ ...f, radius: +e.target.value }))}
                className="w-full"
              />
            </label>
            <label>
              Amount {filterForm.amount}
              <input
                type="range"
                min={0}
                max={300}
                value={filterForm.amount * 100}
                onChange={(e) => setFilterForm((f) => ({ ...f, amount: +e.target.value / 100 }))}
                className="w-full"
              />
            </label>
            <label className="flex items-center gap-1">
              <Checkbox
                checked={filterForm.asSmartFilter}
                onCheckedChange={(e) => setFilterForm((f) => ({ ...f, asSmartFilter: e }))}
              />
              Smart filter (non-destructive)
            </label>
            <Button
              size="sm"
              onClick={() =>
                docId &&
                applyFilter.mutate({
                  id: docId,
                  layerId: activeLayer,
                  filter: filterForm.filter as never,
                  params: {
                    radius: filterForm.radius,
                    amount: filterForm.amount,
                    cellSize: filterForm.radius * 2,
                    distance: filterForm.radius * 2,
                    threshold: 25,
                  },
                  asSmartFilter: filterForm.asSmartFilter,
                })
              }
            >
              Apply filter
            </Button>
            {(doc.layers.find((l) => l.id === activeLayer)?.smartFilters ?? []).map((f) => (
              <div key={f.id} className="flex items-center gap-1 text-xs">
                <Checkbox
                  aria-label={`Enable ${f.filter}`}
                  checked={f.enabled}
                  onCheckedChange={(e) =>
                    docId &&
                    updateSmartFilter.mutate({
                      id: docId,
                      layerId: activeLayer,
                      filterId: f.id,
                      enabled: e,
                    })
                  }
                />
                <span className="flex-1 capitalize">{f.filter.replace(/-/g, ' ')}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${f.filter}`}
                  onClick={() =>
                    docId &&
                    deleteSmartFilter.mutate({ id: docId, layerId: activeLayer, filterId: f.id })
                  }
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </details>
      )}
      {doc && (
        <details>
          <summary className="cursor-pointer font-medium">Export</summary>
          <div className="mt-1 flex flex-col gap-1">
            <ChoiceSelect
              aria-label="Export format"
              className="bg-transparent"
              value={exportForm.format}
              onValueChange={(e) => setExportForm((f) => ({ ...f, format: e as typeof f.format }))}
            >
              {['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif'].map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </ChoiceSelect>
            <label>
              Quality {exportForm.quality}
              <input
                type="range"
                min={1}
                max={100}
                value={exportForm.quality}
                onChange={(e) => setExportForm((f) => ({ ...f, quality: +e.target.value }))}
                className="w-full"
              />
            </label>
            <label>
              Scale {exportForm.scale}×
              <input
                type="range"
                min={25}
                max={400}
                value={exportForm.scale * 100}
                onChange={(e) => setExportForm((f) => ({ ...f, scale: +e.target.value / 100 }))}
                className="w-full"
              />
            </label>
            <Button
              size="sm"
              onClick={() => docId && exportImage.mutate({ id: docId, ...exportForm })}
            >
              Export
            </Button>
          </div>
        </details>
      )}
      <ImagePanelLayersSection state={state} />
    </div>
  );
}

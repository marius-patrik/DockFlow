import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { AccessFormatsSection } from '@/components/image/AccessFormatsSection';
import { AdjustmentsVerifySection } from '@/components/image/AdjustmentsVerifySection';
import { AiSection } from '@/components/image/AiSection';
import { AnalysisSection } from '@/components/image/AnalysisSection';
import { AutomationSection } from '@/components/image/AutomationSection';
import { CollaborationSection } from '@/components/image/CollaborationSection';
import { ColourSection } from '@/components/image/ColourSection';
import { DetailSection } from '@/components/image/DetailSection';
import { EdgeStatesSection } from '@/components/image/EdgeStatesSection';
import { EngineSection } from '@/components/image/EngineSection';
import { ExportExtrasSection } from '@/components/image/ExportExtrasSection';
import { FilterGallerySection } from '@/components/image/FilterGallerySection';
import { FiltersVerifySection } from '@/components/image/FiltersVerifySection';
import { GeneratorsSection } from '@/components/image/GeneratorsSection';
import { HistoryVerifySection } from '@/components/image/HistoryVerifySection';
import { ImportSection } from '@/components/image/ImportSection';
import { InteractiveSection } from '@/components/image/InteractiveSection';
import { LayersSection } from '@/components/image/LayersSection';
import { MetadataSection } from '@/components/image/MetadataSection';
import { OptionsSection } from '@/components/image/OptionsSection';
import { PaintingVerifySection } from '@/components/image/PaintingVerifySection';
import { PrepressSection } from '@/components/image/PrepressSection';
import { PresetsSection } from '@/components/image/PresetsSection';
import { RawPanelsSection } from '@/components/image/RawPanelsSection';
import { RawSection } from '@/components/image/RawSection';
import { RetouchVerifySection } from '@/components/image/RetouchVerifySection';
import { ScriptingSection } from '@/components/image/ScriptingSection';
import { SelectionSection } from '@/components/image/SelectionSection';
import { TimelineSection } from '@/components/image/TimelineSection';
import { ToolInventorySection } from '@/components/image/ToolInventorySection';
import { TransformSection } from '@/components/image/TransformSection';
import { TypeShapeSection } from '@/components/image/TypeShapeSection';
import { TypeShapeVerifySection } from '@/components/image/TypeShapeVerifySection';
import { VerificationSection } from '@/components/image/VerificationSection';
import { WorkspaceSection } from '@/components/image/WorkspaceSection';
import { Button } from '@/components/ui/button';
import { BUILTIN_ADJUSTMENT_DEFAULTS } from '@/lib/image-adjustment-defaults';
import { useTRPC } from '@/lib/trpc';
import type { ImagePanelState } from '@/panels/use-image-panel';
import { hexToRgb, LAYER_BLEND_MODES, type LayerBlendMode } from './image-panel-webgpu';

export function ImagePanelLayersSection({ state }: { state: ImagePanelState }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const adjustmentDefaults = useQuery(trpc.image.adjustmentDefaults.queryOptions());
  const saveAdjustmentDefaults = useMutation(
    trpc.image.saveAdjustmentDefaults.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
    }),
  );
  const savedDefaults = adjustmentDefaults.data?.defaults ?? BUILTIN_ADJUSTMENT_DEFAULTS;
  const {
    docId,
    setDocId,
    activeLayer,
    setActiveLayer,
    bgColor,
    view,
    editTarget,
    setEditTarget,
    adj,
    color,
    list,
    doc,
    invalidate,
    addLayer,
    updateLayer,
    deleteLayer,
    moveLayer,
    duplicateLayer,
    mergeDown,
    flatten,
    addMask,
    applyMask,
    deleteMask,
    invertMask,
    addAdjustmentLayer,
    addFillLayer,
    setLayerStyle,
    transformLayerMut,
    convertSmart,
    rasterize,
    stampVisible,
    createComp,
    applyComp,
    convertMode,
    assignProfile,
    convertProfile,
    setProof,
    colorForm,
    setColorForm,
    proofInfo,
    proofPreview,
    histogramMut,
    saveForWeb,
    exportPdf,
  } = state;
  return (
    <>
      {doc && (
        <details>
          <summary className="cursor-pointer font-medium">Colour &amp; Print</summary>
          <div className="mt-1 flex flex-col gap-1">
            <div className="text-xs opacity-70">
              Mode {(doc.colorMode ?? 'rgb').toUpperCase()} · {doc.bitDepth ?? 8}-bit · profile{' '}
              {doc.profile ?? 'srgb'}
              {doc.proof ? ` · proof ${doc.proof.simulate}` : ''}
            </div>
            <select
              aria-label="Colour mode"
              className="bg-transparent"
              value={colorForm.mode}
              onChange={(e) =>
                setColorForm((f) => ({ ...f, mode: e.target.value as typeof f.mode }))
              }
            >
              {['rgb', 'grayscale', 'cmyk', 'lab', 'indexed', 'duotone', 'bitmap'].map((m) => (
                <option key={m} value={m}>
                  {m.toUpperCase()}
                </option>
              ))}
            </select>
            <label>
              Indexed colours {colorForm.colors}
              <input
                type="range"
                min={2}
                max={256}
                value={colorForm.colors}
                onChange={(e) => setColorForm((f) => ({ ...f, colors: +e.target.value }))}
                className="w-full"
              />
            </label>
            <Button
              size="sm"
              onClick={() =>
                docId &&
                convertMode.mutate({
                  id: docId,
                  mode: colorForm.mode,
                  colors: colorForm.colors,
                  dither: 'diffusion',
                })
              }
            >
              Convert mode
            </Button>
            <select
              aria-label="Working profile"
              className="bg-transparent"
              value={colorForm.profile}
              onChange={(e) =>
                setColorForm((f) => ({ ...f, profile: e.target.value as typeof f.profile }))
              }
            >
              {['srgb', 'adobe-rgb', 'prophoto', 'display-p3'].map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && assignProfile.mutate({ id: docId, profile: colorForm.profile })
                }
              >
                Assign profile
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId && convertProfile.mutate({ id: docId, profile: colorForm.profile })
                }
              >
                Convert to profile
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId &&
                  setProof.mutate({
                    id: docId,
                    proof: doc.proof
                      ? null
                      : {
                          simulate: 'cmyk',
                          intent: 'relative',
                          simulatePaper: true,
                          simulateBlackInk: true,
                          gamutWarning: true,
                        },
                  })
                }
              >
                {doc.proof ? 'Proof off' : 'Proof CMYK'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && proofPreview.mutate({ id: docId })}
              >
                Gamut / ink check
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && histogramMut.mutate({ id: docId })}
              >
                Histogram
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId &&
                  saveForWeb.mutate({
                    id: docId,
                    format: 'jpeg',
                    quality: 80,
                    convertToSrgb: true,
                  })
                }
              >
                Save for Web
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && exportPdf.mutate({ id: docId, marks: true })}
              >
                Print PDF
              </Button>
            </div>
            {proofInfo && <div className="text-xs opacity-80">{proofInfo}</div>}
          </div>
        </details>
      )}
      {doc && (
        <>
          <TypeShapeSection doc={doc} activeLayer={activeLayer} color={color} onDone={invalidate} />
          <RawSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <AiSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <AnalysisSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <TimelineSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <AutomationSection doc={doc} onDone={invalidate} />
          <WorkspaceSection doc={doc} onDone={invalidate} />
          <CollaborationSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <AccessFormatsSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <EngineSection doc={doc} />
          <OptionsSection doc={doc} />
          <PresetsSection doc={doc} onDone={invalidate} />
          <ToolInventorySection doc={doc} />
          <VerificationSection doc={doc} />
          <ExportExtrasSection doc={doc} />
          <FiltersVerifySection doc={doc} />
          <FilterGallerySection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <RawPanelsSection doc={doc} activeLayer={activeLayer} onDone={invalidate} />
          <ScriptingSection doc={doc} onDone={invalidate} />
          <ImportSection doc={doc} onDone={invalidate} />
          <EdgeStatesSection doc={doc} onDone={invalidate} />
          <PrepressSection doc={doc} />
          <DetailSection doc={doc} />
          <InteractiveSection doc={doc} />
          <MetadataSection doc={doc} />
          <ColourSection doc={doc} onDone={invalidate} />
          <SelectionSection doc={doc} />
          <LayersSection doc={doc} />
          <TransformSection doc={doc} />
          <TypeShapeVerifySection doc={doc} />
          <PaintingVerifySection doc={doc} />
          <AdjustmentsVerifySection doc={doc} />
          <RetouchVerifySection doc={doc} />
          <HistoryVerifySection doc={doc} />
          <GeneratorsSection doc={doc} />
        </>
      )}
      {doc && (
        <details>
          <summary className="cursor-pointer font-medium">Non-destructive</summary>
          <div className="mt-1 flex flex-col gap-1">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['brightness-contrast', { brightness: adj.brightness, contrast: adj.contrast }],
                  ['hue-saturation', { hue: adj.hue, saturation: adj.saturation }],
                  ['levels', { inputBlack: 20, inputWhite: 235 }],
                  [
                    'curves',
                    {
                      curvePoints: [
                        { x: 0, y: 0 },
                        { x: 128, y: 160 },
                        { x: 255, y: 255 },
                      ],
                    },
                  ],
                  ['invert', {}],
                  ['black-white', {}],
                  ['posterize', { levels: 4 }],
                  ['threshold', { threshold: 128 }],
                  [
                    'gradient-map',
                    { colorA: { r: 0, g: 0, b: 0 }, colorB: { r: 255, g: 255, b: 255 } },
                  ],
                  ['color-lookup', { lutGrade: 'warm' }],
                  ['selective-color', { selectiveRange: 'reds', selectiveCmyk: [0.2, 0, 0, 0] }],
                  ['shadows-highlights', savedDefaults['shadows-highlights'] ?? {}],
                  ['hdr-toning', savedDefaults['hdr-toning'] ?? {}],
                  ['desaturate', {}],
                  ['match-color', { matchMean: [140, 130, 120] }],
                  [
                    'replace-color',
                    {
                      replaceFrom: { r: 255, g: 0, b: 0 },
                      replaceTo: { r: 0, g: 0, b: 255 },
                      fuzziness: 40,
                    },
                  ],
                  ['equalize', { equalizeCdf: [0, 0.25, 0.5, 0.75, 1] }],
                  ['variations', { variation: 'lighter', density: 0.25 }],
                ] as const
              ).map(([type, params]) => (
                <Button
                  key={type}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    docId && addAdjustmentLayer.mutate({ id: docId, type, params: { ...params } })
                  }
                >
                  {type.replace(/-/g, ' ')}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {(() => {
                const active = doc.layers.find((l) => l.id === activeLayer);
                const type = active?.adjustment?.type;
                const saveable = type === 'shadows-highlights' || type === 'hdr-toning';
                return (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!saveable || saveAdjustmentDefaults.isPending}
                      onClick={() =>
                        saveable &&
                        active?.adjustment &&
                        saveAdjustmentDefaults.mutate({
                          defaults: {
                            ...savedDefaults,
                            [type]: { ...active.adjustment.params },
                          },
                        })
                      }
                    >
                      Save as defaults
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saveAdjustmentDefaults.isPending}
                      onClick={() =>
                        saveAdjustmentDefaults.mutate({ defaults: BUILTIN_ADJUSTMENT_DEFAULTS })
                      }
                    >
                      Reset adjustment defaults
                    </Button>
                  </>
                );
              })()}
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId &&
                  addFillLayer.mutate({
                    id: docId,
                    fill: { type: 'solid', color: hexToRgb(color) },
                  })
                }
              >
                Solid fill
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId &&
                  addFillLayer.mutate({
                    id: docId,
                    fill: {
                      type: 'gradient',
                      color: hexToRgb(color),
                      colorB: hexToRgb(bgColor),
                      angle: 45,
                    },
                  })
                }
              >
                Gradient fill
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => docId && stampVisible.mutate({ id: docId })}
              >
                Stamp visible
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  docId &&
                  createComp.mutate({ id: docId, name: `Comp ${(doc.comps?.length ?? 0) + 1}` })
                }
              >
                New comp
              </Button>
            </div>
            {(doc.comps ?? []).map((comp) => (
              <Button
                key={comp.id}
                size="sm"
                variant="ghost"
                className="justify-start"
                onClick={() => docId && applyComp.mutate({ id: docId, compId: comp.id })}
              >
                Apply {comp.name}
              </Button>
            ))}
            {activeLayer && (
              <>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const layer = doc.layers.find((l) => l.id === activeLayer);
                      if (docId && layer)
                        updateLayer.mutate({
                          id: docId,
                          layerId: activeLayer,
                          clipped: !layer.clipped,
                        });
                    }}
                  >
                    Toggle clipping
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      docId && convertSmart.mutate({ id: docId, layerId: activeLayer })
                    }
                  >
                    Smart object
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => docId && rasterize.mutate({ id: docId, layerId: activeLayer })}
                  >
                    Rasterize
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      docId &&
                      setLayerStyle.mutate({
                        id: docId,
                        layerId: activeLayer,
                        styles: {
                          dropShadow: {
                            enabled: true,
                            color: { r: 0, g: 0, b: 0 },
                            opacity: 0.6,
                            angle: 135,
                            distance: 8,
                            size: 12,
                          },
                          stroke: {
                            enabled: true,
                            color: hexToRgb(color),
                            opacity: 1,
                            size: 3,
                            position: 'outside',
                          },
                        },
                      })
                    }
                  >
                    Shadow + stroke
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      docId &&
                      setLayerStyle.mutate({
                        id: docId,
                        layerId: activeLayer,
                        styles: {
                          outerGlow: {
                            enabled: true,
                            color: hexToRgb(color),
                            opacity: 0.8,
                            size: 16,
                          },
                          bevel: {
                            enabled: true,
                            depth: 1,
                            size: 8,
                            angle: 135,
                            highlightOpacity: 0.7,
                            shadowOpacity: 0.7,
                          },
                        },
                      })
                    }
                  >
                    Glow + bevel
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      docId &&
                      setLayerStyle.mutate({ id: docId, layerId: activeLayer, styles: null })
                    }
                  >
                    Clear style
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ['←', { dx: -10 }],
                      ['→', { dx: 10 }],
                      ['↑', { dy: -10 }],
                      ['↓', { dy: 10 }],
                      ['Scale +', { scaleX: 1.1, scaleY: 1.1 }],
                      ['Scale −', { scaleX: 0.9, scaleY: 0.9 }],
                      ['Rotate 15°', { rotate: 15 }],
                      ['Flip H', { flipH: true }],
                      ['Flip V', { flipV: true }],
                    ] as const
                  ).map(([label, t]) => (
                    <Button
                      key={label}
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        docId && transformLayerMut.mutate({ id: docId, layerId: activeLayer, ...t })
                      }
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <label>
                  Fill opacity
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(
                      (doc.layers.find((l) => l.id === activeLayer)?.fillOpacity ?? 1) * 100,
                    )}
                    onChange={(e) =>
                      docId &&
                      updateLayer.mutate({
                        id: docId,
                        layerId: activeLayer,
                        fillOpacity: +e.target.value / 100,
                      })
                    }
                    className="w-full"
                  />
                </label>
              </>
            )}
          </div>
        </details>
      )}
      <div className="flex items-center justify-between font-medium">
        Layers
        <Button
          size="icon"
          variant="ghost"
          aria-label="New layer"
          disabled={!docId}
          onClick={() => docId && addLayer.mutate({ id: docId })}
        >
          <Plus className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {[...(doc?.layers ?? [])].reverse().map((layer) => (
          <div
            key={layer.id}
            data-highlight-active={layer.id === activeLayer || undefined}
            className="flex items-center gap-1 rounded px-1 py-1"
          >
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label="Toggle visibility"
              onClick={() =>
                docId &&
                updateLayer.mutate({ id: docId, layerId: layer.id, visible: !layer.visible })
              }
            >
              {layer.visible ? (
                <Eye className="size-4" />
              ) : (
                <EyeOff className="size-4 opacity-50" />
              )}
            </Button>
            <Button
              variant="plain"
              size="none"
              type="button"
              className="min-w-0 flex-1 truncate text-start"
              onClick={() => setActiveLayer(layer.id)}
            >
              {layer.clipped ? '↳ ' : ''}
              {layer.name}
              {layer.kind === 'adjustment'
                ? ' ◐'
                : layer.kind === 'fill'
                  ? ' ▣'
                  : layer.kind === 'smart'
                    ? ' ⧉'
                    : layer.kind === 'text'
                      ? ' T'
                      : layer.kind === 'shape'
                        ? ' ◆'
                        : layer.kind === 'frame'
                          ? ' ▭'
                          : ''}
              {layer.styles ? ' fx' : ''}
              {layer.maskPngBase64 ? ' ▦' : ''}
            </Button>
            <select
              aria-label="Blend mode"
              value={layer.blendMode}
              className="bg-transparent text-xs"
              onChange={(e) =>
                docId &&
                updateLayer.mutate({
                  id: docId,
                  layerId: layer.id,
                  blendMode:
                    LAYER_BLEND_MODES.find(
                      (mode): mode is LayerBlendMode => mode === e.target.value,
                    ) ?? 'normal',
                })
              }
            >
              {LAYER_BLEND_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label="Move layer up"
              onClick={() =>
                docId && moveLayer.mutate({ id: docId, layerId: layer.id, direction: 'up' })
              }
            >
              ↑
            </Button>
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label="Delete layer"
              onClick={() => docId && deleteLayer.mutate({ id: docId, layerId: layer.id })}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>
      {doc && activeLayer && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && duplicateLayer.mutate({ id: docId, layerId: activeLayer })}
            >
              Duplicate
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && mergeDown.mutate({ id: docId, layerId: activeLayer })}
            >
              Merge ↓
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && flatten.mutate({ id: docId })}
            >
              Flatten
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'reveal' })
              }
            >
              Mask reveal
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'hide' })
              }
            >
              Mask hide
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!doc.selection}
              onClick={() =>
                docId && addMask.mutate({ id: docId, layerId: activeLayer, mode: 'selection' })
              }
            >
              Mask from selection
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && applyMask.mutate({ id: docId, layerId: activeLayer })}
            >
              Apply mask
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && invertMask.mutate({ id: docId, layerId: activeLayer })}
            >
              Invert mask
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => docId && deleteMask.mutate({ id: docId, layerId: activeLayer })}
            >
              Delete mask
            </Button>
          </div>
          <label>
            Paint target
            <select
              aria-label="Paint target"
              className="ms-1 bg-transparent"
              value={editTarget}
              onChange={(e) => setEditTarget(e.target.value as 'layer' | 'mask')}
            >
              <option value="layer">Layer</option>
              <option value="mask">Mask</option>
            </select>
          </label>
          <label>
            Layer opacity
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((doc.layers.find((l) => l.id === activeLayer)?.opacity ?? 1) * 100)}
              onChange={(e) =>
                docId &&
                updateLayer.mutate({
                  id: docId,
                  layerId: activeLayer,
                  opacity: +e.target.value / 100,
                })
              }
              className="w-full"
            />
          </label>
        </div>
      )}
      {doc && (
        <div className="text-xs text-muted-foreground">
          {doc.name} · {doc.width}×{doc.height} · {doc.resolution ?? 72}ppi ·{' '}
          {Math.round(view.zoom * 100)}%
        </div>
      )}
      {(list.data?.length ?? 0) > 1 && (
        <select
          aria-label="Open document"
          value={docId ?? ''}
          onChange={(e) => setDocId(e.target.value)}
        >
          {list.data!.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

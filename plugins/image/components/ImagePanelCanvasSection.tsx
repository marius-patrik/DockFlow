import { ColorPicker } from '@dockflow/lib/components/ColorPicker';
import { TeachEmptyState } from '@dockflow/lib/components/panel-states/TeachEmptyState';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import type { ImagePanelState } from '@dockflow/plugin-image/components/use-image-panel';
import { clampCanvasZoom } from '@dockflow/plugin-image/functions/image-canvas';
import {
  imageCanvasCursor,
  imageClampPan,
  imageShowTooltips,
  imageWheelZooms,
  imageZoomFactor,
  resolveImageCanvasColour,
} from '@dockflow/plugin-image/functions/image-workspace';
import {
  Bandage,
  Blend,
  Brush,
  Circle,
  Compass,
  Droplet,
  Eraser,
  Hand,
  Lasso,
  PaintBucket,
  Pipette,
  RectangleHorizontal,
  Stamp,
  Sun,
  Waves,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImagePanelNavigator } from './ImagePanelNavigator';
import { fileToBase64, hexToRgb } from './image-panel-webgpu';
export function ImagePanelCanvasSection({ state }: { state: ImagePanelState }) {
  const { t } = useTranslation();
  const [showNavigator, setShowNavigator] = useState(false);
  const {
    trpc,
    queryClient,
    docId,
    activeLayer,
    tool,
    setTool,
    bgColor,
    setBgColor,
    view,
    setView,
    editTarget,
    gradientStyle,
    feather,
    strength,
    cloneSource,
    setCloneSource,
    dodgeRange,
    dragRef,
    size,
    hardness,
    opacity,
    color,
    setColor,
    error,
    canvasRef,
    overlayRef,
    strokeRef,
    fileRef,
    doc,
    imagePrefs,
    openPsd,
    importImage,
    brushStroke,
    fill,
    gradient,
    setSelection,
    retouchStroke,
    patch,
    newDoc,
    toDocCoords,
    drawPreview,
  } = state;
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".psd,image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const dataBase64 = await fileToBase64(file);
          if (/\.psd$/i.test(file.name)) openPsd.mutate({ name: file.name, dataBase64 });
          else importImage.mutate({ name: file.name, dataBase64 });
        }}
      />
      {/* Tool rail: width is the adjustable --image-tool-rail-width
          token. scrollbar-gutter stable both-edges reserves the
          scrollbar space symmetrically so items stay centred whether
          or not the scrollbar shows; children take the full
          content-box width instead of a fixed size the gutter then
          clips (w-12 left a 24px content box for 28px buttons at the
          14px root). shrink-0/min-h-0 keep panel squeeze from
          compressing the rail below its token. */}
      <div
        role="toolbar"
        aria-label="Image tools"
        className="flex w-(--image-tool-rail-width) min-h-0 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-e p-1 [scrollbar-gutter:stable_both-edges]"
      >
        {(
          [
            ['brush', Brush, 'Brush (B)'],
            ['eraser', Eraser, 'Eraser (E)'],
            ['eyedropper', Pipette, 'Eyedropper (I), Alt = background'],
            ['gradient', Blend, 'Gradient (G)'],
            ['fill', PaintBucket, 'Fill'],
            ['rect', RectangleHorizontal, 'Rectangular marquee (M)'],
            ['ellipse', Circle, 'Elliptical marquee'],
            ['lasso', Lasso, 'Lasso (L)'],
            ['clone', Stamp, 'Clone stamp (S), Alt-click sets source'],
            ['heal', Bandage, 'Healing brush, Alt-click sets source'],
            ['spot-heal', Bandage, 'Spot healing brush (J)'],
            ['blur-tool', Droplet, 'Blur tool'],
            ['sharpen-tool', Droplet, 'Sharpen tool'],
            ['smudge', Waves, 'Smudge tool'],
            ['dodge', Sun, 'Dodge (O)'],
            ['burn', Sun, 'Burn'],
            ['sponge', Droplet, 'Sponge (desaturate; Alt = saturate)'],
            ['liquify', Waves, 'Liquify forward warp'],
            ['patch', Bandage, 'Patch: drag from selection to source'],
            ['hand', Hand, 'Hand / pan (H)'],
          ] as const
        ).map(([id, Icon, label]) => (
          <Tip key={id} content={imageShowTooltips(imagePrefs) ? label : null} side="right">
            <Button
              size="icon"
              variant={tool === id ? 'default' : 'ghost'}
              aria-label={label}
              aria-pressed={tool === id}
              className="w-full"
              onClick={() => setTool(id)}
            >
              <Icon className="size-4" />
            </Button>
          </Tip>
        ))}
        <Tip content={imageShowTooltips(imagePrefs) ? 'Toggle navigator' : null} side="right">
          <Button
            size="icon"
            variant={showNavigator ? 'default' : 'ghost'}
            aria-label="Toggle navigator"
            aria-pressed={showNavigator}
            className="w-full"
            onClick={() => setShowNavigator((shown) => !shown)}
          >
            <Compass className="size-4" />
          </Button>
        </Tip>
        {/* Compact swatch-only pickers: the full picker carries a hex
            text input far wider than the rail and was clipped. The
            swatch button fills the rail content box like the tools. */}
        <ColorPicker
          compact
          value={color}
          onChange={setColor}
          label="Foreground colour"
          className="w-full shrink-0 [&>button]:w-full"
        />
        <ColorPicker
          compact
          value={bgColor}
          onChange={setBgColor}
          label="Background colour"
          className="w-full shrink-0 [&>button]:w-full"
        />
        <Button
          variant="plain"
          size="none"
          type="button"
          className="w-full shrink-0 justify-center text-xs text-muted-foreground"
          aria-label="Swap foreground and background (X)"
          onClick={() => {
            setColor(bgColor);
            setBgColor(color);
          }}
        >
          ⇄
        </Button>
        <div className="mt-1 flex w-full shrink-0 flex-wrap justify-center gap-0.5">
          {[
            '#000000',
            '#ffffff',
            '#ff0000',
            '#ff8000',
            '#ffff00',
            '#00c000',
            '#0080ff',
            '#8000ff',
          ].map((c) => (
            <Button
              variant="plain"
              size="none"
              key={c}
              type="button"
              aria-label={`Swatch ${c}`}
              className="size-3.5 rounded-sm border"
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
      </div>
      <div
        className="relative min-w-0 flex-1"
        style={{ background: resolveImageCanvasColour(imagePrefs) }}
      >
        {!doc ? (
          <TeachEmptyState
            icon={<Brush className="size-6" />}
            title={t('panelStates.noImageTitle')}
            purpose={t('panelStates.noImagePurpose')}
            primary={{ label: t('panelStates.newImage'), onAction: newDoc }}
            secondary={{
              label: t('panelStates.openImage'),
              onAction: () => fileRef.current?.click(),
            }}
          />
        ) : (
          <>
            <canvas
              ref={canvasRef}
              className="absolute inset-0 size-full"
              role="img"
              aria-label={t('a11y.imageCanvas')}
            />
            <canvas
              ref={overlayRef}
              className="absolute inset-0 size-full touch-none"
              style={{ cursor: imageCanvasCursor(imagePrefs, tool) }}
              onWheel={(e) => {
                if (imageWheelZooms(imagePrefs, e)) {
                  e.preventDefault();
                  setView((v) => ({
                    ...v,
                    zoom: clampCanvasZoom(v.zoom * imageZoomFactor(imagePrefs, e.deltaY)),
                  }));
                }
              }}
              onPointerDown={async (e) => {
                if (!doc || !docId) return;
                (e.target as HTMLElement).setPointerCapture(e.pointerId);
                const pt = toDocCoords(e);
                if (tool === 'hand') {
                  dragRef.current = {
                    start: pt,
                    points: [pt],
                    panStart: { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY },
                  };
                  return;
                }
                if (tool === 'eyedropper') {
                  const sampled = await queryClient.fetchQuery(
                    trpc.image.sampleColor.queryOptions({ id: docId, x: pt.x, y: pt.y, size: 3 }),
                  );
                  if (e.altKey) setBgColor(sampled.hex);
                  else setColor(sampled.hex);
                  return;
                }
                if (tool === 'fill') {
                  if (activeLayer)
                    fill.mutate({
                      id: docId,
                      layerId: activeLayer,
                      color: hexToRgb(color),
                      opacity,
                    });
                  return;
                }
                if (
                  tool === 'rect' ||
                  tool === 'ellipse' ||
                  tool === 'lasso' ||
                  tool === 'gradient'
                ) {
                  dragRef.current = { start: pt, points: [pt] };
                  return;
                }
                if ((tool === 'clone' || tool === 'heal') && e.altKey) {
                  setCloneSource({ x: pt.x, y: pt.y });
                  return;
                }
                if (tool === 'patch') {
                  dragRef.current = { start: pt, points: [pt] };
                  return;
                }
                if (!activeLayer) return;
                strokeRef.current = [pt];
                drawPreview();
              }}
              onPointerMove={(e) => {
                const pt = doc ? toDocCoords(e) : null;
                if (dragRef.current?.panStart) {
                  const p0 = dragRef.current.panStart;
                  setView((v) => ({
                    ...v,
                    ...imageClampPan(
                      imagePrefs,
                      { panX: p0.panX + e.clientX - p0.x, panY: p0.panY + e.clientY - p0.y },
                      Math.max(e.currentTarget.clientWidth, e.currentTarget.clientHeight) / 2,
                    ),
                  }));
                  return;
                }
                if (dragRef.current && pt) {
                  dragRef.current.points.push(pt);
                  drawPreview();
                  return;
                }
                if (!strokeRef.current.length || !pt) return;
                strokeRef.current.push(pt);
                drawPreview();
              }}
              onPointerUp={() => {
                const drag = dragRef.current;
                dragRef.current = null;
                if (drag && docId && doc) {
                  const a = drag.start;
                  const b = drag.points[drag.points.length - 1] ?? a;
                  if (tool === 'gradient' && activeLayer) {
                    gradient.mutate({
                      id: docId,
                      layerId: activeLayer,
                      from: a,
                      to: b,
                      colorA: hexToRgb(color),
                      colorB: hexToRgb(bgColor),
                      style: gradientStyle,
                      opacity,
                    });
                  } else if (tool === 'rect' || tool === 'ellipse') {
                    setSelection.mutate({
                      id: docId,
                      selection: {
                        kind: tool,
                        x: Math.min(a.x, b.x),
                        y: Math.min(a.y, b.y),
                        width: Math.abs(b.x - a.x),
                        height: Math.abs(b.y - a.y),
                        feather,
                      },
                    });
                  } else if (tool === 'patch' && activeLayer) {
                    patch.mutate({
                      id: docId,
                      layerId: activeLayer,
                      offset: { x: b.x - a.x, y: b.y - a.y },
                    });
                  } else if (tool === 'lasso' && drag.points.length > 2) {
                    const xs = drag.points.map((pt) => pt.x);
                    const ys = drag.points.map((pt) => pt.y);
                    setSelection.mutate({
                      id: docId,
                      selection: {
                        kind: 'polygon',
                        x: Math.min(...xs),
                        y: Math.min(...ys),
                        width: Math.max(...xs) - Math.min(...xs),
                        height: Math.max(...ys) - Math.min(...ys),
                        points: drag.points,
                        feather,
                      },
                    });
                  }
                  drawPreview();
                  return;
                }
                const points = strokeRef.current;
                strokeRef.current = [];
                drawPreview();
                if (!docId || !activeLayer || !points.length) return;
                const retouchTools: Record<string, string> = {
                  clone: 'clone',
                  heal: 'heal',
                  'spot-heal': 'spot-heal',
                  'blur-tool': 'blur',
                  'sharpen-tool': 'sharpen',
                  smudge: 'smudge',
                  dodge: 'dodge',
                  burn: 'burn',
                  sponge: 'sponge-desaturate',
                  liquify: 'liquify-forward',
                };
                if (retouchTools[tool]) {
                  retouchStroke.mutate({
                    id: docId,
                    layerId: activeLayer,
                    tool: retouchTools[tool] as never,
                    points,
                    size,
                    hardness,
                    strength,
                    source: cloneSource ?? undefined,
                    range: dodgeRange,
                  });
                  return;
                }
                brushStroke.mutate({
                  id: docId,
                  layerId: activeLayer,
                  points,
                  size,
                  hardness,
                  color: hexToRgb(color),
                  opacity,
                  erase: tool === 'eraser',
                  target: editTarget,
                });
              }}
            />
          </>
        )}
        {doc && showNavigator && <ImagePanelNavigator state={state} />}
        {error && (
          <div className="absolute bottom-2 start-2 rounded bg-destructive px-2 py-1 text-xs text-white">
            {error}
          </div>
        )}
      </div>
    </>
  );
}

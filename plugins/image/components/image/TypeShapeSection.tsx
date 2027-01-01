import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { getImageHost } from '../image-host/get-image-host';
import type { ImageOutputs } from '../image-host/image-host-types';

type Doc = ImageOutputs['get'];
const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};
const inputCls = 'w-full rounded-(--input-radius) border bg-transparent px-1 py-0.5 text-xs';
const labelCls = 'text-caption opacity-70';
/** New text layer size (px, document content). */
const DEFAULT_TEXT_LAYER_FONT_SIZE_PX = 48;

/** Slice 6 panel section: type layers, shape layers, frames, work paths,
 * font/glyph browser. All rendering is server-side (image.* procedures). */
export function TypeShapeSection({
  doc,
  activeLayer,
  color,
  onDone,
}: {
  doc: Doc;
  activeLayer: string | null;
  color: string;
  onDone: () => void;
}) {
  const trpc = getImageHost().useTrpc();
  const onSuccess = { onSuccess: onDone };
  const addText = useMutation(trpc.image.addTextLayer.mutationOptions(onSuccess));
  const updateText = useMutation(trpc.image.updateText.mutationOptions(onSuccess));
  const addShape = useMutation(trpc.image.addShapeLayer.mutationOptions(onSuccess));
  const updateShape = useMutation(trpc.image.updateShape.mutationOptions(onSuccess));
  const addFrame = useMutation(trpc.image.addFrameLayer.mutationOptions(onSuccess));
  const strokePath = useMutation(trpc.image.strokePath.mutationOptions(onSuccess));
  const deletePath = useMutation(trpc.image.deletePath.mutationOptions(onSuccess));
  const pathToSelection = useMutation(trpc.image.pathToSelection.mutationOptions(onSuccess));
  const selectionToPath = useMutation(trpc.image.selectionToPath.mutationOptions(onSuccess));
  const fonts = useQuery(trpc.image.fonts.queryOptions());
  const layer = doc.layers.find((l) => l.id === activeLayer);
  const uid = useId();
  const [textForm, setTextForm] = useState({
    text: 'Type here',
    fontFamily: 'Noto Sans',
    fontSize: DEFAULT_TEXT_LAYER_FONT_SIZE_PX,
    x: 40,
    y: 40,
    boxWidth: 0,
    align: 'left' as 'left' | 'center' | 'right' | 'justify',
    bold: false,
    italic: false,
    warpStyle: 'none' as 'none' | 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'twist',
    warpBend: 40,
  });
  const [shapeForm, setShapeForm] = useState({
    shape: 'rounded-rect' as 'rect' | 'rounded-rect' | 'ellipse' | 'polygon' | 'star' | 'line',
    x: 60,
    y: 60,
    width: 220,
    height: 160,
    radius: 24,
    sides: 6,
    points: 5,
    strokeWidth: 0,
  });
  const [glyphQuery, setGlyphQuery] = useState('');
  const glyphs = useQuery(
    trpc.image.glyphs.queryOptions(
      { family: textForm.fontFamily, query: glyphQuery, offset: 0, limit: 60 },
      { enabled: glyphQuery.length > 0 },
    ),
  );
  const textParams = () => ({
    text: textForm.text,
    x: textForm.x,
    y: textForm.y,
    boxWidth: textForm.boxWidth || undefined,
    fontFamily: textForm.fontFamily,
    fontSize: textForm.fontSize,
    color: hexToRgb(color),
    align: textForm.align,
    bold: textForm.bold,
    italic: textForm.italic,
    warp:
      textForm.warpStyle === 'none'
        ? undefined
        : { style: textForm.warpStyle, bend: textForm.warpBend },
  });
  const shapeParams = () => ({
    shape: shapeForm.shape,
    x: shapeForm.x,
    y: shapeForm.y,
    width: shapeForm.width,
    height: shapeForm.height,
    radius: shapeForm.radius,
    sides: shapeForm.sides,
    points: shapeForm.points,
    fill: { type: 'solid' as const, color: hexToRgb(color) },
    stroke:
      shapeForm.strokeWidth > 0
        ? { color: { r: 0, g: 0, b: 0 }, width: shapeForm.strokeWidth }
        : undefined,
  });
  return (
    <details>
      <summary className="cursor-pointer font-medium">Type &amp; Shapes</summary>
      <div className="mt-1 flex flex-col gap-2">
        <div className="flex flex-col gap-1">
          <span className={labelCls}>Type layer (foreground colour)</span>
          <Textarea
            aria-label="Type layer (foreground colour)"
            className={inputCls}
            rows={2}
            value={textForm.text}
            onChange={(e) => setTextForm({ ...textForm, text: e.target.value })}
          />
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label="Font family"
              className={inputCls}
              value={textForm.fontFamily}
              onValueChange={(e) => setTextForm({ ...textForm, fontFamily: e })}
            >
              {(fonts.data ?? [{ family: 'Noto Sans' }]).map((f) => (
                <option key={f.family} value={f.family}>
                  {f.family}
                </option>
              ))}
            </ChoiceSelect>
            <NumericInput
              id={`${uid}-font-size`}
              className={inputCls}
              aria-label="Font size"
              min={1}
              step={1}
              value={textForm.fontSize}
              onChange={(fontSize) => setTextForm({ ...textForm, fontSize })}
            />
            <ChoiceSelect
              aria-label="Text alignment"
              className={inputCls}
              value={textForm.align}
              onValueChange={(e) => setTextForm({ ...textForm, align: e as typeof textForm.align })}
            >
              {['left', 'center', 'right', 'justify'].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </ChoiceSelect>
          </div>
          <div className="flex gap-1">
            {(['x', 'y', 'boxWidth'] as const).map((key) => (
              <NumericInput
                key={key}
                id={`${uid}-text-${key}`}
                className={inputCls}
                aria-label={key === 'boxWidth' ? 'Paragraph box width (0 = point type)' : key}
                step={1}
                value={textForm[key]}
                onChange={(value) => setTextForm({ ...textForm, [key]: value })}
              />
            ))}
            <ChoiceSelect
              aria-label="Warp style"
              className={inputCls}
              value={textForm.warpStyle}
              onValueChange={(e) =>
                setTextForm({
                  ...textForm,
                  warpStyle: e as typeof textForm.warpStyle,
                })
              }
            >
              {['none', 'arc', 'arch', 'bulge', 'flag', 'wave', 'twist'].map((w) => (
                <option key={w} value={w}>
                  warp {w}
                </option>
              ))}
            </ChoiceSelect>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => addText.mutate({ id: doc.id, text: textParams() })}
            >
              Add type layer
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={layer?.kind !== 'text'}
              onClick={() =>
                activeLayer &&
                updateText.mutate({ id: doc.id, layerId: activeLayer, text: textParams() })
              }
            >
              Update type
            </Button>
            <Button
              size="sm"
              variant={textForm.bold ? 'default' : 'outline'}
              onClick={() => setTextForm({ ...textForm, bold: !textForm.bold })}
            >
              B
            </Button>
            <Button
              size="sm"
              variant={textForm.italic ? 'default' : 'outline'}
              onClick={() => setTextForm({ ...textForm, italic: !textForm.italic })}
            >
              I
            </Button>
          </div>
          <Input
            className={inputCls}
            placeholder="Glyph search (char or hex)…"
            aria-label="Glyph search (char or hex)"
            value={glyphQuery}
            onChange={(e) => setGlyphQuery(e.target.value)}
          />
          {glyphs.data && (
            <div className="flex flex-wrap gap-0.5 text-base">
              {glyphs.data.glyphs.map((g) => (
                <Tip key={g.codepoint} content={g.name}>
                  <Button
                    variant="ghost"
                    size="default"
                    type="button"
                    aria-label={g.name}
                    className="rounded px-1 hover:bg-accent"
                    onClick={() => setTextForm({ ...textForm, text: textForm.text + g.char })}
                  >
                    {g.char}
                  </Button>
                </Tip>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <span className={labelCls}>Shape / frame layer</span>
          <div className="flex gap-1">
            <ChoiceSelect
              aria-label="Shape"
              className={inputCls}
              value={shapeForm.shape}
              onValueChange={(e) =>
                setShapeForm({ ...shapeForm, shape: e as typeof shapeForm.shape })
              }
            >
              {['rect', 'rounded-rect', 'ellipse', 'polygon', 'star', 'line'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </ChoiceSelect>
            {(['width', 'height', 'radius', 'sides', 'points', 'strokeWidth'] as const).map(
              (key) => (
                <NumericInput
                  key={key}
                  id={`${uid}-shape-${key}`}
                  className={inputCls}
                  aria-label={key}
                  step={1}
                  value={shapeForm[key]}
                  onChange={(value) => setShapeForm({ ...shapeForm, [key]: value })}
                />
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => addShape.mutate({ id: doc.id, shape: shapeParams() })}
            >
              Add shape layer
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={layer?.kind !== 'shape'}
              onClick={() =>
                activeLayer &&
                updateShape.mutate({ id: doc.id, layerId: activeLayer, shape: shapeParams() })
              }
            >
              Update shape
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                addFrame.mutate({
                  id: doc.id,
                  frame: {
                    shape:
                      shapeForm.shape === 'ellipse'
                        ? 'ellipse'
                        : shapeForm.shape === 'rounded-rect'
                          ? 'rounded-rect'
                          : 'rect',
                    x: shapeForm.x,
                    y: shapeForm.y,
                    width: shapeForm.width,
                    height: shapeForm.height,
                    radius: shapeForm.radius,
                  },
                })
              }
            >
              Add frame
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <span className={labelCls}>Work paths ({doc.paths?.length ?? 0})</span>
          <Button
            size="sm"
            variant="outline"
            disabled={!doc.selection}
            onClick={() => selectionToPath.mutate({ id: doc.id })}
          >
            Selection → path
          </Button>
          {(doc.paths ?? []).map((path) => (
            <div key={path.id} className="flex items-center gap-1 text-xs">
              <span className="flex-1 truncate">{path.name}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  strokePath.mutate({
                    id: doc.id,
                    pathId: path.id,
                    color: hexToRgb(color),
                    width: 3,
                  })
                }
              >
                Stroke
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => pathToSelection.mutate({ id: doc.id, pathId: path.id })}
              >
                Select
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => deletePath.mutate({ id: doc.id, pathId: path.id })}
              >
                Delete
              </Button>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}

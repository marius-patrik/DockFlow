import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation } from '@tanstack/react-query';
import { Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  CadDesign,
  CadDrawing,
  CadDrawingAnnotation,
  CadDrawingView,
  CadDrawingViewKind,
} from '../../functions/cad-types';
import {
  createDefaultDrawing,
  DRAWING_SHEET_PRESETS,
  drawingModelHash,
  scaleLabel,
} from '../../functions/drawings';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Drawings sidebar section (Fusion parity §14): create drawings from
 * the design/assembly, sheets (ISO/ASME presets, custom size, title
 * block, border/zones, revision table), base/projected/section/
 * detail/auxiliary/break/exploded/flat-pattern views, overall
 * dimensions, GD&T/datum/surface/weld/balloon/note/revision-cloud
 * annotations, BOM/hole/bend tables, server generation with
 * out-of-date flag + update, SVG/DXF/PDF download and 1:1 print
 * calibration check. Agents get the same via `cad.drawing*` MCP.
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';

function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

const VIEW_BUTTONS: Array<{ kind: CadDrawingViewKind; label: string }> = [
  { kind: 'base', label: 'Base (iso)' },
  { kind: 'projected', label: 'Projected' },
  { kind: 'section', label: 'Section' },
  { kind: 'detail', label: 'Detail' },
  { kind: 'auxiliary', label: 'Auxiliary' },
  { kind: 'break', label: 'Break' },
  { kind: 'broken-out-section', label: 'Broken-out' },
  { kind: 'exploded', label: 'Exploded' },
  { kind: 'flat-pattern', label: 'Flat pattern' },
];

export function DrawingSection({
  design,
  designName,
  bbox,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  designName: string;
  bbox: { min: [number, number, number]; max: [number, number, number] } | null;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const generate = useMutation(trpc.cad.drawingGenerate.mutationOptions());
  const exportDrawing = useMutation(trpc.cad.drawingExport.mutationOptions());
  const printCheck = useMutation(trpc.cad.drawingPrintCheck.mutationOptions());
  const renumber = useMutation(trpc.cad.drawingRenumberBalloons.mutationOptions());

  const drawings = design.drawings ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const drawing = drawings.find((entry) => entry.id === selectedId) ?? drawings[0] ?? null;
  const [generated, setGenerated] = useState<Awaited<
    ReturnType<typeof generate.mutateAsync>
  > | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [measuredMm, setMeasuredMm] = useState(100);
  const [printResult, setPrintResult] = useState<Awaited<
    ReturnType<typeof printCheck.mutateAsync>
  > | null>(null);

  const updateDrawing = (next: CadDrawing) => {
    onChange({
      ...design,
      drawings: drawings.map((entry) => (entry.id === next.id ? next : entry)),
    });
  };

  const addDrawing = () => {
    const created = createDefaultDrawing(`Drawing${drawings.length + 1}`);
    created.source = (design.components?.length ?? 0) > 0 ? 'assembly' : 'design';
    onChange({ ...design, drawings: [...drawings, created] });
    setSelectedId(created.id);
    setGenerated(null);
  };

  const addView = (kind: CadDrawingViewKind) => {
    if (!drawing) return;
    const sheet = drawing.sheets[0];
    if (!sheet) return;
    const index = drawing.views.length;
    const view: CadDrawingView = {
      id: uid('view'),
      name: `${kind} ${index + 1}`,
      sheetId: sheet.id,
      kind,
      parentViewId: kind === 'projected' ? drawing.views[0]?.id : undefined,
      projectedDirection: kind === 'projected' ? 'right' : undefined,
      orientation: kind === 'base' ? 'isometric' : kind === 'auxiliary' ? 'custom' : 'front',
      normal: kind === 'auxiliary' ? [1, -1, 0.5] : undefined,
      position: [90 + (index % 3) * 120, 210 - Math.floor(index / 3) * 90],
      scale: kind === 'detail' ? 2 : 1,
      style: 'hidden-lines',
      centreMarks: true,
      threadCosmetic: true,
      tangentEdges: 'show',
      section:
        kind === 'section' || kind === 'broken-out-section'
          ? {
              offsetMm: 0,
              mode: kind === 'section' ? 'full' : 'broken-out',
              label: String.fromCharCode(65 + index),
              hatchPattern: 'ansi31',
              hatchAngleDeg: 45,
              hatchScaleMm: 3,
            }
          : undefined,
      detail:
        kind === 'detail' || kind === 'broken-out-section'
          ? {
              shape: 'circle',
              centre: bbox
                ? [(bbox.min[0] + bbox.max[0]) / 2, (bbox.min[1] + bbox.max[1]) / 2, bbox.max[2]]
                : [0, 0, 0],
              radiusMm: 15,
              label: String.fromCharCode(65 + index),
            }
          : undefined,
      break:
        kind === 'break'
          ? { axis: 'horizontal', fromMm: -5, toMm: 15, gapMm: 4, style: 'zigzag' }
          : undefined,
      exploded: kind === 'exploded' ? { factor: 1.6 } : undefined,
      flatPattern: kind === 'flat-pattern' ? { bendAnnotations: true } : undefined,
    };
    updateDrawing({ ...drawing, views: [...drawing.views, view] });
  };

  const addOverallDimensions = () => {
    if (!drawing || !bbox) return;
    const front = drawing.views.find((view) => view.orientation === 'front') ?? drawing.views[0];
    const top = drawing.views.find((view) => view.orientation === 'top') ?? front;
    if (!front || !top) return;
    const [minX, minY, minZ] = bbox.min;
    const [maxX, maxY, maxZ] = bbox.max;
    updateDrawing({
      ...drawing,
      dimensions: [
        ...drawing.dimensions,
        {
          id: uid('dim'),
          viewId: front.id,
          kind: 'linear-horizontal',
          points: [
            [minX, minY, minZ],
            [maxX, minY, minZ],
          ],
          tolerance: { mode: 'symmetric', plusMm: 0.1 },
        },
        {
          id: uid('dim'),
          viewId: front.id,
          kind: 'linear-vertical',
          points: [
            [minX, minY, minZ],
            [minX, minY, maxZ],
          ],
        },
        {
          id: uid('dim'),
          viewId: top.id,
          kind: 'linear-vertical',
          points: [
            [minX, minY, maxZ],
            [minX, maxY, maxZ],
          ],
        },
      ],
    });
  };

  const addAnnotation = (kind: CadDrawingAnnotation['kind']) => {
    if (!drawing) return;
    const index = drawing.annotations.length;
    const base: CadDrawingAnnotation = {
      id: uid('ann'),
      kind,
      viewId: drawing.views[0]?.id,
      position: [70 + index * 18, 245 - index * 8],
      anchor: bbox ? [bbox.max[0], bbox.min[1], bbox.max[2]] : [0, 0, 0],
    };
    const annotation: CadDrawingAnnotation =
      kind === 'gdt'
        ? { ...base, symbol: 'flatness', toleranceMm: 0.05, datums: ['A'] }
        : kind === 'datum'
          ? { ...base, datumLetter: 'A' }
          : kind === 'surface-texture'
            ? { ...base, raMicrometers: 1.6, lay: 'M', cutoffMm: 0.8 }
            : kind === 'weld'
              ? { ...base, weldType: 'fillet', weldSizeMm: 5, weldLengthMm: 30, tailNote: 'GTAW' }
              : kind === 'balloon'
                ? { ...base, bomItem: index + 1 }
                : kind === 'note'
                  ? {
                      ...base,
                      viewId: undefined,
                      position: [25, 255 - index * 12],
                      text: 'Material: {material}\nMass: {mass}',
                    }
                  : kind === 'revision-cloud'
                    ? {
                        ...base,
                        viewId: undefined,
                        cloudPoints: [
                          [60, 200],
                          [180, 200],
                          [180, 240],
                          [60, 240],
                        ],
                        deltaTag: String(index + 1),
                      }
                    : { ...base, text: 'Leader note' };
    updateDrawing({ ...drawing, annotations: [...drawing.annotations, annotation] });
  };

  const runGenerate = async () => {
    if (!drawing) return;
    try {
      const result = await generate.mutateAsync({ document: design, drawing, designName });
      setGenerated(result);
      setSheetIndex(0);
      updateDrawing(result.updatedDrawing as CadDrawing);
      onNotice(result.generated.warnings.length ? result.generated.warnings.join('; ') : null);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'drawing generation failed');
    }
  };

  const runExport = async (format: 'svg' | 'dxf' | 'pdf') => {
    if (!drawing) return;
    try {
      const result = await exportDrawing.mutateAsync({
        document: design,
        drawing,
        designName,
        format,
        sheetIndex,
      });
      if (result.base64) {
        const bytes = Uint8Array.from(atob(result.base64), (char) => char.charCodeAt(0));
        downloadBlob(result.filename, new Blob([bytes], { type: result.mime }));
      } else if (result.content) {
        downloadBlob(result.filename, new Blob([result.content], { type: result.mime }));
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'drawing export failed');
    }
  };

  const outOfDate =
    drawing?.generatedHash !== undefined && drawing.generatedHash !== drawingModelHash(design);
  const sheet = drawing?.sheets[0];

  return (
    <div className="space-y-2 border-t border-border pt-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-muted-foreground">
          Drawings ({drawings.length})
        </div>
        <Button type="button" size="sm" variant="outline" onClick={addDrawing}>
          <Plus className="size-3" /> Drawing
        </Button>
      </div>
      {!drawing && (
        <p className="text-xs text-muted-foreground">
          Create a drawing from this {design.components?.length ? 'assembly' : 'design'}: sheets,
          views, dimensions, GD&T, BOM and PDF/DXF export.
        </p>
      )}
      {drawing && sheet && (
        <>
          <ChoiceSelect
            aria-label="Drawing"
            className={selectClass}
            value={drawing.id}
            onValueChange={(event) => {
              setSelectedId(event);
              setGenerated(null);
            }}
          >
            {drawings.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </ChoiceSelect>
          {outOfDate && (
            <p className="text-xs font-medium text-destructive">
              Out of date — model changed since generation. Update the drawing.
            </p>
          )}
          <div className="grid grid-cols-2 gap-1">
            <ChoiceSelect
              aria-label="Drawing standard"
              className={selectClass}
              value={drawing.standard}
              onValueChange={(event) =>
                updateDrawing({
                  ...drawing,
                  standard: event as CadDrawing['standard'],
                })
              }
            >
              <option value="ISO">ISO</option>
              <option value="ASME">ASME</option>
            </ChoiceSelect>
            <ChoiceSelect
              aria-label="Sheet size"
              className={selectClass}
              value={sheet.preset}
              onValueChange={(event) =>
                updateDrawing({
                  ...drawing,
                  sheets: drawing.sheets.map((entry, index) =>
                    index === 0 ? { ...entry, preset: event as typeof entry.preset } : entry,
                  ),
                })
              }
            >
              {Object.keys(DRAWING_SHEET_PRESETS).map((preset) => (
                <option key={preset} value={preset}>
                  {preset}
                </option>
              ))}
              <option value="custom">Custom</option>
            </ChoiceSelect>
            <ChoiceSelect
              aria-label="General tolerance"
              className={selectClass}
              value={drawing.generalTolerance ?? 'medium'}
              onValueChange={(event) =>
                updateDrawing({
                  ...drawing,
                  generalTolerance: event as CadDrawing['generalTolerance'],
                })
              }
            >
              <option value="fine">ISO 2768-f</option>
              <option value="medium">ISO 2768-m</option>
              <option value="coarse">ISO 2768-c</option>
              <option value="very-coarse">ISO 2768-v</option>
            </ChoiceSelect>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                updateDrawing({
                  ...drawing,
                  sheets: [
                    ...drawing.sheets,
                    {
                      id: uid('sheet'),
                      name: `Sheet${drawing.sheets.length + 1}`,
                      preset: sheet.preset,
                      border: true,
                      zones: true,
                      revisionTable: true,
                      titleBlock: sheet.titleBlock,
                    },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Sheet ({drawing.sheets.length})
            </Button>
          </div>

          <div className="text-xs font-medium text-muted-foreground">
            Views ({drawing.views.length})
          </div>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {drawing.views.map((view) => (
              <li key={view.id} className="flex items-center justify-between gap-1">
                <span className="truncate">
                  {view.name} · {view.kind} · {scaleLabel(view.scale)} · {view.style}
                </span>
                <Button
                  variant="ghost"
                  size="default"
                  type="button"
                  aria-label={`Remove view ${view.name}`}
                  onClick={() =>
                    updateDrawing({
                      ...drawing,
                      views: drawing.views.filter((entry) => entry.id !== view.id),
                      dimensions: drawing.dimensions.filter((d) => d.viewId !== view.id),
                    })
                  }
                >
                  <Trash2 className="size-3" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-1">
            {VIEW_BUTTONS.map((button) => (
              <Button
                key={button.kind}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addView(button.kind)}
              >
                {button.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1">
            <Button type="button" size="sm" variant="outline" onClick={addOverallDimensions}>
              Overall dimensions ({drawing.dimensions.length})
            </Button>
            {(
              [
                ['gdt', 'GD&T'],
                ['datum', 'Datum'],
                ['surface-texture', 'Surface'],
                ['weld', 'Weld'],
                ['balloon', 'Balloon'],
                ['leader', 'Leader'],
                ['note', 'Note'],
                ['revision-cloud', 'Rev cloud'],
              ] as Array<[CadDrawingAnnotation['kind'], string]>
            ).map(([kind, label]) => (
              <Button
                key={kind}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => addAnnotation(kind)}
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1 text-xs text-muted-foreground">
            {(
              [
                ['bom', 'BOM'],
                ['holeTable', 'Holes'],
                ['bendTable', 'Bends'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-1" htmlFor={`drawing-table-${key}`}>
                <Checkbox
                  id={`drawing-table-${key}`}
                  checked={drawing.tables?.[key]?.enabled ?? false}
                  onCheckedChange={(event) => {
                    const tables = drawing.tables ?? {};
                    const current = tables[key];
                    updateDrawing({
                      ...drawing,
                      tables: {
                        ...tables,
                        [key]:
                          key === 'bom'
                            ? {
                                enabled: event,
                                mode: tables.bom?.mode ?? 'parts-only',
                                sort: tables.bom?.sort ?? 'item',
                                position: tables.bom?.position ?? [300, 250],
                              }
                            : {
                                enabled: event,
                                position: current?.position ?? [300, 190],
                              },
                      },
                    });
                  }}
                />
                {label}
              </label>
            ))}
          </div>
          <ChoiceSelect
            aria-label="BOM mode"
            className={selectClass}
            value={drawing.tables?.bom?.mode ?? 'parts-only'}
            onValueChange={(event) =>
              updateDrawing({
                ...drawing,
                tables: {
                  ...drawing.tables,
                  bom: {
                    enabled: drawing.tables?.bom?.enabled ?? true,
                    mode: event as 'structured' | 'parts-only',
                    sort: drawing.tables?.bom?.sort ?? 'item',
                    position: drawing.tables?.bom?.position ?? [300, 250],
                  },
                },
              })
            }
          >
            <option value="parts-only">BOM parts only</option>
            <option value="structured">BOM structured</option>
          </ChoiceSelect>

          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              onClick={() => void runGenerate()}
              disabled={generate.isPending}
            >
              <RefreshCw className="size-3" /> {outOfDate ? 'Update drawing' : 'Generate'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                const result = await renumber.mutateAsync({ document: design, drawing });
                updateDrawing(result.drawing as CadDrawing);
              }}
            >
              Renumber balloons
            </Button>
            {(['svg', 'dxf', 'pdf'] as const).map((format) => (
              <Button
                key={format}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void runExport(format)}
              >
                <Download className="size-3" /> {format.toUpperCase()}
              </Button>
            ))}
          </div>

          {generated && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <span>
                  {generated.generated.sheets.length} sheet(s) · BOM{' '}
                  {generated.generated.bom.length} · holes {generated.generated.holes.length} ·
                  bends {generated.generated.bends.length}
                </span>
                {generated.sheetsSvg.length > 1 && (
                  <ChoiceSelect
                    aria-label="Preview sheet"
                    className={selectClass}
                    value={sheetIndex}
                    onValueChange={(event) => setSheetIndex(Number(event))}
                  >
                    {generated.generated.sheets.map((entry, index) => (
                      <option key={entry.sheetId} value={index}>
                        Sheet {index + 1}
                      </option>
                    ))}
                  </ChoiceSelect>
                )}
              </div>
              <img
                alt={`${drawing.name} sheet preview`}
                className="w-full rounded border border-border bg-white"
                src={`data:image/svg+xml;utf8,${encodeURIComponent(generated.sheetsSvg[sheetIndex] ?? '')}`}
              />
              <ul className="text-xs text-muted-foreground">
                {generated.generated.bom.map((row) => (
                  <li key={row.item}>
                    {row.item}. {row.description} ×{row.quantity} · {row.material}
                    {row.massGrams !== null ? ` · ${row.massGrams.toFixed(1)} g` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-end gap-1">
            <label
              className="block flex-1 text-xs text-muted-foreground"
              htmlFor="drawing-print-mm"
            >
              Printed calibration bar (mm, expect 100)
              <NumericInput
                id="drawing-print-mm"
                aria-label="Printed calibration bar (mm, expect 100)"
                step={0.01}
                className="h-7 text-xs"
                value={measuredMm}
                onChange={setMeasuredMm}
              />
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () =>
                setPrintResult(await printCheck.mutateAsync({ expectedMm: 100, measuredMm }))
              }
            >
              Verify 1:1
            </Button>
          </div>
          {printResult && (
            <p className="text-xs text-muted-foreground">
              {printResult.pass ? 'Print scale OK' : 'Print scale off'} (
              {printResult.errorPercent.toFixed(2)}%, correction ×
              {printResult.correctionFactor.toFixed(4)})
            </p>
          )}
        </>
      )}
    </div>
  );
}

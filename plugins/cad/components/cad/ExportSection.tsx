import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CadDesign } from '../../functions/cad-types';
import { getCadHost } from '../cad-host/get-cad-host';

interface ExportFile {
  filename: string;
  mime: string;
  dataBase64: string;
  report: {
    triangles?: number;
    volumeMm3?: number;
    warnings?: string[];
    files?: string[];
    rows?: unknown[];
    entities?: number;
    bends?: number;
  };
}

function downloadFile(file: ExportFile) {
  const bytes = Uint8Array.from(atob(file.dataBase64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function downloadText(filename: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

const MODEL_FORMATS = ['step', 'iges', 'stl', '3mf', 'obj', 'gltf', 'usd', 'ply'] as const;

/**
 * Export sidebar section (Fusion parity §1): unified model export
 * (STEP AP203/AP214/AP242 with names/colours, IGES, STL/3MF/OBJ/
 * glTF/USD/PLY with refinement), selected-component export, batch
 * per-component ZIP, sketch/flat-pattern DXF, BOM CSV/XLSX,
 * parameters CSV, CAM setup sheet + tool list, simulation report
 * and drawing PDF. Formats without a writer are listed with their
 * status, never faked.
 */
export function ExportSection({
  design,
  designName,
  onNotice,
}: {
  design: CadDesign;
  designName: string;
  onNotice: (message: string | null) => void;
}) {
  const { t } = useTranslation();
  const trpc = getCadHost().useCadApi();
  const [format, setFormat] = useState<(typeof MODEL_FORMATS)[number]>('step');
  const [stepSchema, setStepSchema] = useState<'AP203' | 'AP214' | 'AP242'>('AP214');
  const [unit, setUnit] = useState<'mm' | 'cm' | 'm' | 'in'>('mm');
  const [stlBinary, setStlBinary] = useState(true);
  const [deviationMm, setDeviationMm] = useState(0.2);
  const [angleDegrees, setAngleDegrees] = useState(28.65);
  const [maxEdgeMm, setMaxEdgeMm] = useState(0);
  const [deselected, setDeselected] = useState<Set<string>>(new Set());
  const [lastReport, setLastReport] = useState<string | null>(null);

  const catalogue = useQuery(trpc.cad.export.catalogue.queryOptions());
  const model = useMutation(trpc.cad.export.model.mutationOptions());
  const batch = useMutation(trpc.cad.export.batch.mutationOptions());
  const sketchDxf = useMutation(trpc.cad.export.sketchDxf.mutationOptions());
  const flatPattern = useMutation(trpc.cad.export.flatPattern.mutationOptions());
  const bom = useMutation(trpc.cad.export.bom.mutationOptions());
  const parameters = useMutation(trpc.cad.export.parameters.mutationOptions());
  const camSetupSheet = useMutation(trpc.cad.export.camSetupSheet.mutationOptions());
  const simulationReport = useMutation(trpc.cad.export.simulationReport.mutationOptions());
  const drawingPdf = useMutation(trpc.cad.export.drawingPdf.mutationOptions());

  const components = design.components ?? [];
  const rootHasSolid = design.features.some((feature) => feature.kind !== 'sketch');
  const selectable = [
    ...(rootHasSolid ? [{ id: '__root__', name: t('cadExport.rootBody') }] : []),
    ...components.map((component) => ({ id: component.id, name: component.name })),
  ];
  const instanceIds =
    components.length === 0
      ? undefined
      : selectable.filter((entry) => !deselected.has(entry.id)).map((entry) => entry.id);
  const options = {
    unit,
    stepSchema,
    stlBinary,
    deviationMm,
    angleDegrees,
    maxEdgeMm,
    instanceIds,
  };

  const act = async (run: () => Promise<ExportFile>) => {
    onNotice(null);
    try {
      const file = await run();
      downloadFile(file);
      const report = file.report;
      setLastReport(
        [
          file.filename,
          report.triangles !== undefined
            ? t('cadExport.reportTriangles', { count: report.triangles })
            : null,
          report.volumeMm3 !== undefined
            ? t('cadExport.reportVolume', { volume: report.volumeMm3.toFixed(1) })
            : null,
          report.files ? t('cadExport.reportFiles', { count: report.files.length }) : null,
          report.rows ? t('cadExport.reportRows', { count: report.rows.length }) : null,
          report.entities !== undefined
            ? t('cadExport.reportEntities', { count: report.entities })
            : null,
          ...(report.warnings ?? []),
        ]
          .filter(Boolean)
          .join(' · '),
      );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : t('cadExport.failed'));
    }
  };

  const selectClass =
    'mt-0.5 w-full rounded-md border bg-background px-1.5 py-1 text-xs text-foreground';

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Download className="size-3.5" aria-hidden />
        {t('cadExport.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadExport.hint')}</p>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="text-xs text-muted-foreground">
          {t('cadExport.format')}
          <ChoiceSelect
            className={selectClass}
            value={format}
            onValueChange={(event) => setFormat(event as typeof format)}
          >
            {MODEL_FORMATS.map((id) => (
              <option key={id} value={id}>
                {catalogue.data?.formats.find((entry) => entry.id === id)?.label ?? id}
              </option>
            ))}
          </ChoiceSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          {t('cadExport.unit')}
          <ChoiceSelect
            className={selectClass}
            value={unit}
            onValueChange={(event) => setUnit(event as typeof unit)}
          >
            <option value="mm">mm</option>
            <option value="cm">cm</option>
            <option value="m">m</option>
            <option value="in">in</option>
          </ChoiceSelect>
        </label>
        {format === 'step' && (
          <label className="text-xs text-muted-foreground">
            {t('cadExport.stepSchema')}
            <ChoiceSelect
              className={selectClass}
              value={stepSchema}
              onValueChange={(event) => setStepSchema(event as typeof stepSchema)}
            >
              <option value="AP203">AP203</option>
              <option value="AP214">AP214</option>
              <option value="AP242">AP242</option>
            </ChoiceSelect>
          </label>
        )}
        {format === 'stl' && (
          <label className="flex items-end gap-1.5 pb-1 text-xs text-muted-foreground">
            <Checkbox checked={stlBinary} onCheckedChange={(event) => setStlBinary(event)} />
            {t('cadExport.stlBinary')}
          </label>
        )}
      </div>

      {format !== 'step' && format !== 'iges' && (
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <label htmlFor="cad-export-deviation" className="text-xs text-muted-foreground">
            {t('cadExport.deviation')}
            <NumericInput
              id="cad-export-deviation"
              className="mt-0.5 h-7"
              value={deviationMm}
              min={0.001}
              max={10}
              step={0.05}
              unit="mm"
              onChange={setDeviationMm}
            />
          </label>
          <label htmlFor="cad-export-angle" className="text-xs text-muted-foreground">
            {t('cadExport.angle')}
            <NumericInput
              id="cad-export-angle"
              className="mt-0.5 h-7"
              value={angleDegrees}
              min={1}
              max={90}
              step={1}
              unit="deg"
              onChange={setAngleDegrees}
            />
          </label>
          <label htmlFor="cad-export-max-edge" className="text-xs text-muted-foreground">
            {t('cadExport.maxEdge')}
            <NumericInput
              id="cad-export-max-edge"
              className="mt-0.5 h-7"
              value={maxEdgeMm}
              min={0}
              max={1000}
              step={0.5}
              unit="mm"
              onChange={setMaxEdgeMm}
            />
          </label>
        </div>
      )}

      {components.length > 0 && (
        <div className="mt-2">
          <div className="text-xs font-medium text-muted-foreground">
            {t('cadExport.selection')}
          </div>
          <ul className="mt-1 space-y-0.5">
            {selectable.map((entry) => (
              <li key={entry.id}>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Checkbox
                    checked={!deselected.has(entry.id)}
                    onCheckedChange={(event) => {
                      setDeselected((previous) => {
                        const next = new Set(previous);
                        if (event) next.delete(entry.id);
                        else next.add(entry.id);
                        return next;
                      });
                    }}
                  />
                  <span className="min-w-0 truncate">{entry.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button
          size="sm"
          disabled={model.isPending}
          onClick={() =>
            void act(() => model.mutateAsync({ document: design, designName, format, options }))
          }
        >
          {t('cadExport.export')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={batch.isPending}
          onClick={() =>
            void act(() => batch.mutateAsync({ document: design, designName, format, options }))
          }
        >
          {t('cadExport.batch')}
        </Button>
      </div>
      {lastReport && <p className="mt-1.5 text-xs text-muted-foreground">{lastReport}</p>}

      <div className="mt-3 text-xs font-medium text-muted-foreground">
        {t('cadExport.dataReports')}
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(() =>
              bom.mutateAsync({ document: design, designName, format: 'csv', options }),
            )
          }
        >
          {t('cadExport.bomCsv')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(() =>
              bom.mutateAsync({ document: design, designName, format: 'xlsx', options }),
            )
          }
        >
          {t('cadExport.bomXlsx')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void act(() => parameters.mutateAsync({ document: design, designName }))}
        >
          {t('cadExport.parameters')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(() => sketchDxf.mutateAsync({ document: design, designName, unit }))
          }
        >
          {t('cadExport.sketchDxf')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(async () => {
              const file = await flatPattern.mutateAsync({ document: design, designName });
              downloadText(
                file.filename.replace(/\.dxf$/, '-bend-table.csv'),
                file.bendTableCsv,
                'text/csv',
              );
              return file;
            })
          }
        >
          {t('cadExport.flatPattern')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(async () => {
              const file = await camSetupSheet.mutateAsync({ document: design, designName });
              downloadText(
                file.filename.replace(/-setup-sheet\.html$/, '-tool-list.csv'),
                file.toolListCsv,
                'text/csv',
              );
              return file;
            })
          }
        >
          {t('cadExport.camSetup')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void act(() => simulationReport.mutateAsync({ document: design, designName }))
          }
        >
          {t('cadExport.simulationReport')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void act(() => drawingPdf.mutateAsync({ document: design, designName }))}
        >
          {t('cadExport.drawingPdf')}
        </Button>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
          {t('cadExport.catalogue')}
        </summary>
        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          {(catalogue.data?.formats ?? []).map((entry) => (
            <li key={entry.id}>
              {entry.label} — {entry.kind === 'status' ? entry.statusNote : entry.writer}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

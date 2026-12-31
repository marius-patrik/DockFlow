import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Import } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CadDesign } from '../../functions/cad-types';
import { getCadHost } from '../cad-host/get-cad-host';

interface OpenedDesign {
  id: number;
  name: string;
  document: CadDesign;
  updatedAt: string;
}

interface ImportReport {
  format: string;
  label: string;
  kind: string;
  unit: string;
  unitSource: string;
  bodies?: Array<{ name: string; color?: string; material?: string; triangles: number }>;
  layers?: Array<{ name: string; entities: number }>;
  triangles?: number;
  entities?: number;
  volumeMm3?: number;
  watertight?: boolean;
  openEdges?: number;
  warnings: string[];
}

type ImportTarget = 'base-feature' | 'new-body' | 'new-component' | 'new-design';

/**
 * Import sidebar section (Fusion parity §1): STEP/IGES solids,
 * DXF/SVG sketches, STL/OBJ/PLY/3MF mesh bodies as editable base
 * features, with unit/heal/target options and an inspect report;
 * insert component from another design (linked); standard-part
 * catalogue generated as editable features. Formats without a
 * decoder are listed with their status, never faked.
 */
export function ImportSection({
  design,
  designId,
  savedDesigns,
  onChange,
  onNotice,
  onOpen,
}: {
  design: CadDesign;
  designId: number | null;
  savedDesigns: Array<{ id: number; name: string }>;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
  onOpen: (row: OpenedDesign) => void;
}) {
  const { t } = useTranslation();
  const trpc = getCadHost().useCadApi();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ fileName: string; dataBase64: string } | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [target, setTarget] = useState<ImportTarget>('base-feature');
  const [unit, setUnit] = useState<'auto' | 'mm' | 'cm' | 'm' | 'in' | 'ft'>('auto');
  const [heal, setHeal] = useState(true);
  const [componentDesignId, setComponentDesignId] = useState<number | null>(null);
  const [partId, setPartId] = useState('socket-head-cap-screw');
  const [partSize, setPartSize] = useState('M6');
  const [partLength, setPartLength] = useState(20);

  const catalogue = useQuery(trpc.cad.import.catalogue.queryOptions());
  const inspect = useMutation(trpc.cad.import.inspect.mutationOptions());
  const intoDesign = useMutation(trpc.cad.import.intoDesign.mutationOptions());
  const insertComponent = useMutation(trpc.cad.import.insertComponent.mutationOptions());
  const insertStandardPart = useMutation(trpc.cad.import.insertStandardPart.mutationOptions());
  const create = useMutation(trpc.cad.create.mutationOptions());

  const options = { target, unit, heal, stitchToleranceMm: 0.001 };
  const act = async (run: () => Promise<void>) => {
    onNotice(null);
    try {
      await run();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : t('cadImport.failed'));
    }
  };

  const chooseFile = (file: File) =>
    act(async () => {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buffer.length; i += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
      }
      const payload = { fileName: file.name, dataBase64: btoa(binary) };
      setPending(payload);
      const result = await inspect.mutateAsync({ ...payload, options });
      setReport(result.report as ImportReport);
    });

  const runImport = () =>
    act(async () => {
      if (!pending) return;
      const result = await intoDesign.mutateAsync({ ...pending, document: design, options });
      setReport(result.report as ImportReport);
      if (target === 'new-design') {
        const row = await create.mutateAsync({
          name: pending.fileName.replace(/\.[^.]+$/, '') || 'Imported design',
          document: result.document,
        });
        onOpen(row);
      } else {
        onChange(result.document);
      }
      setPending(null);
    });

  const formats = catalogue.data?.formats ?? [];
  const parts = catalogue.data?.standardParts ?? [];
  const selectedPart = parts.find((part) => part.id === partId);
  const accept = formats.flatMap((format) => format.extensions.map((ext) => `.${ext}`)).join(',');

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Import className="size-3.5" aria-hidden />
        {t('cadImport.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadImport.hint')}</p>
      <input
        ref={fileRef}
        type="file"
        accept={accept}
        className="hidden"
        aria-label={t('cadImport.chooseFile')}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void chooseFile(file);
          event.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          {t('cadImport.chooseFile')}
        </Button>
        {pending && <span className="min-w-0 truncate text-xs">{pending.fileName}</span>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <label className="text-xs text-muted-foreground">
          {t('cadImport.target')}
          <ChoiceSelect
            className="mt-0.5 w-full rounded-md border bg-background px-1.5 py-1 text-xs text-foreground"
            value={target}
            onValueChange={(event) => setTarget(event as ImportTarget)}
          >
            <option value="base-feature">{t('cadImport.targets.baseFeature')}</option>
            <option value="new-body">{t('cadImport.targets.newBody')}</option>
            <option value="new-component">{t('cadImport.targets.newComponent')}</option>
            <option value="new-design">{t('cadImport.targets.newDesign')}</option>
          </ChoiceSelect>
        </label>
        <label className="text-xs text-muted-foreground">
          {t('cadImport.unit')}
          <ChoiceSelect
            className="mt-0.5 w-full rounded-md border bg-background px-1.5 py-1 text-xs text-foreground"
            value={unit}
            onValueChange={(event) => setUnit(event as typeof unit)}
          >
            <option value="auto">{t('cadImport.units.auto')}</option>
            <option value="mm">mm</option>
            <option value="cm">cm</option>
            <option value="m">m</option>
            <option value="in">in</option>
            <option value="ft">ft</option>
          </ChoiceSelect>
        </label>
      </div>
      <label className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Checkbox checked={heal} onCheckedChange={(event) => setHeal(event)} />
        {t('cadImport.heal')}
      </label>
      {report && (
        <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
          <div>
            {t('cadImport.reportFormat', { label: report.label, unit: report.unit })} (
            {report.unitSource})
          </div>
          {report.triangles !== undefined && (
            <div>
              {t('cadImport.reportMesh', {
                triangles: report.triangles,
                volume: (report.volumeMm3 ?? 0).toFixed(1),
              })}
              {report.watertight !== undefined &&
                ` · ${report.watertight ? t('cadImport.watertight') : t('cadImport.openEdges', { count: report.openEdges ?? 0 })}`}
            </div>
          )}
          {report.entities !== undefined && (
            <div>{t('cadImport.reportSketch', { entities: report.entities })}</div>
          )}
          {report.bodies?.map((body) => (
            <div key={body.name} className="truncate">
              {body.name}
              {body.material ? ` · ${body.material}` : ''}
              {body.color ? ` · ${body.color}` : ''}
              {body.triangles > 0 ? ` · ${body.triangles}` : ''}
            </div>
          ))}
          {report.layers?.map((layer) => (
            <div key={layer.name} className="truncate">
              {t('cadImport.reportLayer', { name: layer.name, entities: layer.entities })}
            </div>
          ))}
          {report.warnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      )}
      <Button
        size="sm"
        className="mt-2"
        disabled={!pending || intoDesign.isPending}
        onClick={() => void runImport()}
      >
        {t('cadImport.import')}
      </Button>

      <div className="mt-3 text-xs font-medium text-muted-foreground">
        {t('cadImport.insertComponent')}
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <ChoiceSelect
          aria-label={t('cadImport.insertComponent')}
          className="min-w-0 flex-1 rounded-md border bg-background px-1.5 py-1 text-xs"
          value={componentDesignId ?? ''}
          onValueChange={(event) => setComponentDesignId(Number(event) || null)}
        >
          <option value="">{t('cadImport.chooseDesign')}</option>
          {savedDesigns
            .filter((entry) => entry.id !== designId)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
        </ChoiceSelect>
        <Button
          size="sm"
          variant="outline"
          disabled={componentDesignId === null}
          onClick={() =>
            act(async () => {
              if (componentDesignId === null) return;
              const result = await insertComponent.mutateAsync({
                document: design,
                designId: componentDesignId,
              });
              onChange(result.document);
            })
          }
        >
          {t('cadImport.insert')}
        </Button>
      </div>

      <div className="mt-3 text-xs font-medium text-muted-foreground">
        {t('cadImport.standardPart')}
      </div>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-1.5">
        <ChoiceSelect
          aria-label={t('cadImport.standardPart')}
          className="min-w-0 rounded-md border bg-background px-1.5 py-1 text-xs"
          value={partId}
          onValueChange={(event) => setPartId(event)}
        >
          {parts.map((part) => (
            <option key={part.id} value={part.id}>
              {part.label} ({part.standard})
            </option>
          ))}
        </ChoiceSelect>
        <ChoiceSelect
          aria-label={t('cadImport.size')}
          className="rounded-md border bg-background px-1.5 py-1 text-xs"
          value={partSize}
          onValueChange={(event) => setPartSize(event)}
        >
          {(selectedPart?.sizes ?? []).map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </ChoiceSelect>
        <div className="text-xs text-muted-foreground">
          {t('cadImport.length')}
          <NumericInput
            id="cad-import-part-length"
            aria-label={t('cadImport.length')}
            className="mt-0.5 h-7 w-16"
            value={partLength}
            min={1}
            max={500}
            step={1}
            unit="mm"
            onChange={setPartLength}
          />
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="mt-1.5"
        onClick={() =>
          act(async () => {
            const result = await insertStandardPart.mutateAsync({
              document: design,
              partId,
              size: partSize,
              lengthMm: partLength,
              target: 'new-component',
            });
            onChange(result.document);
          })
        }
      >
        {t('cadImport.insertPart')}
      </Button>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
          {t('cadImport.catalogue')}
        </summary>
        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
          {formats.map((format) => (
            <li key={format.id}>
              {format.label} — {format.kind === 'status' ? format.statusNote : format.decoder}
            </li>
          ))}
          {catalogue.data && <li>{catalogue.data.manufacturerSearch.note}</li>}
        </ul>
      </details>
    </div>
  );
}

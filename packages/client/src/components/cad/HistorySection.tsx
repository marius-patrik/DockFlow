import { Download, Plus, Star, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyFeatureEdit } from '@/lib/cad/apply-feature-edit';
import { capturePosition } from '@/lib/cad/capture-position';
import { convertDirectToParametric } from '@/lib/cad/convert-direct-to-parametric';
import { deleteFeatureWithHealing } from '@/lib/cad/delete-feature-with-healing';
import { deletePreview } from '@/lib/cad/delete-preview';
import { featureEditFields } from '@/lib/cad/feature-edit-fields';
import { modelParameters } from '@/lib/cad/model-parameters';
import { parametersToCsv } from '@/lib/cad/parameters-to-csv';
import { reorderFeature } from '@/lib/cad/reorder-feature';
import { repairReference } from '@/lib/cad/repair-reference';
import { setHistoryCapture } from '@/lib/cad/set-history-capture';
import { sortParameters } from '@/lib/cad/sort-parameters';
import { syncLinkedParameters } from '@/lib/cad/sync-linked-parameters';
import { timelineEntries } from '@/lib/cad/timeline-entries';
import type { CadDesign, CadParameterUnit } from '@/lib/cad-types';
import { downloadCsv } from './HistorySection/download-csv';
import { HistoryFeatureSection } from './HistorySection/feature-section';
import { uid } from './HistorySection/uid';
import { useHistorySection } from './HistorySection/use-history-section';

const UNITS: CadParameterUnit[] = ['mm', 'cm', 'm', 'in', 'deg', 'unitless'];
export function HistorySection({
  design,
  selectedFeatureId,
  warnings,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  selectedFeatureId: string | null;
  warnings: string[];
  onChange: (design: CadDesign) => void;
  onNotice: (message: string) => void;
}) {
  const core = useHistorySection({ design, selectedFeatureId, warnings, onChange, onNotice });
  const {
    t,
    query,
    setQuery,
    componentId,
    setComponentId,
    parameterComponent,
    setParameterComponent,
    dragFeatureId,
    setDragFeatureId,
    pendingDelete,
    setPendingDelete,
    sheetValues,
    setSheetValues,
    selectedFeature,
    lost,
    run,
    sortBy,
    setSortBy,
    parameterFileRef,
    parameters,
    groups,
    marker,
    importCsv,
  } = core;
  return (
    <div className="space-y-4">
      {warnings.length > 0 && (
        <div className="space-y-1 text-xs text-warning" role="status">
          {warnings.map((warning) => (
            <div key={warning}>⚠ {warning}</div>
          ))}
        </div>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>
            Timeline marker: {marker}/{design.features.length}
          </span>
          <span className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => onChange({ ...design })}
            >
              Recompute all
            </Button>
            {design.timelineMarker !== undefined && (
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1 text-xs"
                onClick={() => onChange({ ...design, timelineMarker: undefined })}
              >
                To end
              </Button>
            )}
          </span>
        </div>
        <input
          type="range"
          aria-label="Timeline marker"
          className="w-full"
          min={0}
          max={design.features.length}
          step={1}
          value={marker}
          onChange={(event) => onChange({ ...design, timelineMarker: Number(event.target.value) })}
        />
      </div>

      <div className="space-y-2">
        <div className="text-xs font-medium text-muted-foreground">
          {t('cadHistoryDepth.title')}
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={design.historyCapture !== false}
            onChange={(e) => run(() => setHistoryCapture(design, e.target.checked).document)}
          />
          {t('cadHistoryDepth.capture')}
        </label>
        {design.historyCapture === false && (
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => run(() => convertDirectToParametric(design).document)}
          >
            {t('cadHistoryDepth.convert')}
          </Button>
        )}
        <select
          aria-label={t('cadHistoryDepth.component')}
          className="h-7 w-full rounded-md border border-border bg-background px-1 text-xs"
          value={componentId}
          onChange={(e) => setComponentId(e.target.value)}
        >
          <option value="">{t('cadHistoryDepth.root')}</option>
          {(design.components ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="text-xs text-muted-foreground">{t('cadHistoryDepth.timeline')}</div>
        <ul className="space-y-1">
          {timelineEntries(design, componentId || undefined).map((entry) => (
            <li
              key={`${entry.kind}-${entry.id}`}
              draggable={entry.kind === 'feature'}
              onDragStart={() => setDragFeatureId(entry.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFeatureId)
                  run(() => reorderFeature(design, dragFeatureId, entry.index).document);
                setDragFeatureId(null);
              }}
              className="flex items-center gap-1 rounded border border-border px-1 py-0.5 text-xs"
            >
              <span className="min-w-0 flex-1 truncate">{entry.name}</span>
              <span className="text-muted-foreground">{entry.featureKind ?? entry.kind}</span>
            </li>
          ))}
        </ul>
        {(design.components ?? []).map((instance) => (
          <Button
            key={instance.id}
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() =>
              run(
                () =>
                  capturePosition(design, instance.id, uid('capture'), `Capture ${instance.name}`)
                    .document,
              )
            }
          >
            {t('cadHistoryDepth.capturePosition')}: {instance.name}
          </Button>
        ))}
        {selectedFeature && (
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              {t('cadHistoryDepth.editFeature')}: {selectedFeature.name}
            </div>
            {featureEditFields(selectedFeature).map((field) => (
              <div key={field.field} className="flex items-center gap-1 text-xs">
                <span className="w-24 shrink-0 truncate text-muted-foreground">{field.field}</span>
                <Input
                  aria-label={`${selectedFeature.name} ${field.field}`}
                  className="h-6 flex-1 text-xs"
                  defaultValue={
                    Array.isArray(field.value) ? field.value.join(', ') : String(field.value)
                  }
                  key={`${selectedFeature.id}-${field.field}-${String(field.value)}`}
                  onBlur={(e) => {
                    const text = e.target.value.trim();
                    const value =
                      field.type === 'number'
                        ? Number(text)
                        : field.type === 'boolean'
                          ? text === 'true'
                          : field.type === 'tuple'
                            ? text.split(',').map((v) => Number(v.trim()))
                            : text;
                    run(
                      () =>
                        applyFeatureEdit(design, selectedFeature.id, { [field.field]: value })
                          .document,
                    );
                  }}
                />
              </div>
            ))}
            {pendingDelete === selectedFeature.id ? (
              <div className="space-y-1 text-xs" role="alert">
                {deletePreview(design, selectedFeature.id).healed.map((line) => (
                  <div key={line}>{line}</div>
                ))}
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-6 px-1 text-xs"
                  onClick={() => {
                    run(() => deleteFeatureWithHealing(design, selectedFeature.id).document);
                    setPendingDelete(null);
                  }}
                >
                  {t('cadHistoryDepth.confirmDelete')}
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1 text-xs"
                onClick={() => setPendingDelete(selectedFeature.id)}
              >
                {t('cadHistoryDepth.deleteFeature')}
              </Button>
            )}
          </div>
        )}
        {lost.length > 0 && (
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">
              {t('cadHistoryDepth.lostReferences')}
            </div>
            {lost.map((entry) => (
              <div
                key={`${entry.featureId}-${entry.field}`}
                className="flex items-center gap-1 text-xs"
              >
                <span className="min-w-0 flex-1 truncate">
                  {entry.featureName}.{entry.field} → {entry.missingId}
                </span>
                <select
                  aria-label={`${t('cadHistoryDepth.repick')} ${entry.featureName} ${entry.field}`}
                  className="h-6 rounded-md border border-border bg-background px-1 text-xs"
                  defaultValue=""
                  onChange={(e) =>
                    e.target.value &&
                    run(
                      () =>
                        repairReference(design, entry.featureId, entry.field, e.target.value)
                          .document,
                    )
                  }
                >
                  <option value="">{t('cadHistoryDepth.repick')}</option>
                  {design.features.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Feature groups</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            disabled={!selectedFeatureId}
            onClick={() =>
              selectedFeatureId &&
              onChange({
                ...design,
                featureGroups: [
                  ...groups,
                  {
                    id: uid('group'),
                    name: `Group ${groups.length + 1}`,
                    featureIds: [selectedFeatureId],
                  },
                ],
              })
            }
          >
            <Plus className="size-3" /> Group selected
          </Button>
        </div>
        <ul className="space-y-1">
          {groups.map((group) => (
            <li key={group.id} className="flex items-center gap-1 text-xs">
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${group.name}`}
                onClick={() =>
                  onChange({
                    ...design,
                    featureGroups: groups.map((entry) =>
                      entry.id === group.id ? { ...entry, collapsed: !entry.collapsed } : entry,
                    ),
                  })
                }
              >
                {group.collapsed ? '▸' : '▾'}
              </Button>
              <Input
                aria-label="Group name"
                className="h-6 flex-1 text-xs"
                defaultValue={group.name}
                onBlur={(event) =>
                  onChange({
                    ...design,
                    featureGroups: groups.map((entry) =>
                      entry.id === group.id ? { ...entry, name: event.target.value } : entry,
                    ),
                  })
                }
              />
              <span className="text-muted-foreground">{group.featureIds.length}</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1 text-xs"
                disabled={!selectedFeatureId || group.featureIds.includes(selectedFeatureId)}
                onClick={() =>
                  selectedFeatureId &&
                  onChange({
                    ...design,
                    featureGroups: groups.map((entry) =>
                      entry.id === group.id
                        ? { ...entry, featureIds: [...entry.featureIds, selectedFeatureId] }
                        : entry,
                    ),
                  })
                }
              >
                Add selected
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                aria-label={`Delete group ${group.name}`}
                onClick={() =>
                  onChange({
                    ...design,
                    featureGroups: groups.filter((entry) => entry.id !== group.id),
                  })
                }
              >
                <Trash2 className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <HistoryFeatureSection {...core} />

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Parameters</span>
          <span className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() =>
                onChange({
                  ...design,
                  parameters: [
                    ...parameters,
                    { name: `param${parameters.length + 1}`, value: 10, unit: 'mm' },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Add
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1"
              aria-label="Export parameters CSV"
              onClick={() => downloadCsv('parameters.csv', parametersToCsv(parameters))}
            >
              <Download className="size-3" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1"
              aria-label="Import parameters CSV"
              onClick={() => parameterFileRef.current?.click()}
            >
              <Upload className="size-3" />
            </Button>
          </span>
        </div>
        <div className="mb-1 flex gap-1">
          <Input
            aria-label="Search parameters"
            className="h-6 flex-1 text-xs"
            placeholder="Search…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Sort parameters"
            className="h-6 rounded-md border border-border bg-background px-1 text-xs"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as typeof sortBy)}
          >
            <option value="name">Name</option>
            <option value="value">Value</option>
            <option value="unit">Unit</option>
          </select>
          <select
            aria-label={t('cadHistoryDepth.parameterComponent')}
            className="h-6 rounded-md border border-border bg-background px-1 text-xs"
            value={parameterComponent}
            onChange={(e) => setParameterComponent(e.target.value)}
          >
            <option value="">{t('cadHistoryDepth.allComponents')}</option>
            {(design.components ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <ul className="space-y-1">
          {sortParameters(
            parameters.filter((p) => !parameterComponent || p.componentId === parameterComponent),
            query,
            sortBy,
          ).map((parameter) => {
            const index = parameters.findIndex((entry) => entry.name === parameter.name);
            const patch = (changes: Partial<typeof parameter>) =>
              onChange({
                ...design,
                parameters: parameters.map((entry, i) =>
                  i === index ? { ...entry, ...changes } : entry,
                ),
              });
            return (
              <li key={parameter.name} className="space-y-1 text-xs">
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1"
                    aria-label={`${parameter.favourite ? 'Unfavourite' : 'Favourite'} ${parameter.name}`}
                    aria-pressed={!!parameter.favourite}
                    onClick={() => patch({ favourite: !parameter.favourite || undefined })}
                  >
                    <Star className="size-3" fill={parameter.favourite ? 'currentColor' : 'none'} />
                  </Button>
                  <Input
                    aria-label="Parameter name"
                    className="h-6 w-24 text-xs"
                    defaultValue={parameter.name}
                    onBlur={(event) => {
                      const name = event.target.value.trim();
                      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) patch({ name });
                    }}
                  />
                  <Input
                    aria-label={`Parameter ${parameter.name} value or expression`}
                    className="h-6 flex-1 text-xs"
                    defaultValue={parameter.expression ?? String(parameter.value)}
                    onBlur={(event) => {
                      const text = event.target.value.trim();
                      const numeric = Number(text);
                      patch(
                        Number.isFinite(numeric) && text !== ''
                          ? { value: numeric, expression: undefined }
                          : { expression: text },
                      );
                    }}
                  />
                  <select
                    aria-label={`Parameter ${parameter.name} unit`}
                    className="h-6 rounded-md border border-border bg-background px-1 text-xs"
                    value={parameter.unit ?? 'mm'}
                    onChange={(event) => patch({ unit: event.target.value as CadParameterUnit })}
                  >
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1"
                    aria-label={`Delete parameter ${parameter.name}`}
                    onClick={() =>
                      onChange({
                        ...design,
                        parameters: parameters.filter((_, i) => i !== index),
                      })
                    }
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
                <Input
                  aria-label={`Parameter ${parameter.name} comment`}
                  className="h-6 text-xs"
                  placeholder="Comment"
                  defaultValue={parameter.comment ?? ''}
                  onBlur={(event) => patch({ comment: event.target.value || undefined })}
                />
                <Input
                  aria-label={`${t('cadHistoryDepth.linkCell')} ${parameter.name}`}
                  className="h-6 text-xs"
                  placeholder={t('cadHistoryDepth.linkCell')}
                  defaultValue={
                    parameter.link ? `${parameter.link.source}!${parameter.link.cell}` : ''
                  }
                  onBlur={(event) => {
                    const [source, cell] = event.target.value.split('!');
                    patch({ link: source && cell ? { source, cell } : undefined });
                  }}
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-1 space-y-1">
          <Input
            aria-label={t('cadHistoryDepth.sheetValues')}
            className="h-6 text-xs"
            placeholder={t('cadHistoryDepth.sheetValues')}
            value={sheetValues}
            onChange={(e) => setSheetValues(e.target.value)}
          />
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() => {
              const values: Record<string, number> = {};
              for (const line of sheetValues.split(/[\n;]/)) {
                const [key, raw] = line.split('=');
                if (key && raw) values[key.trim()] = Number(raw.trim());
              }
              run(() => {
                const synced = syncLinkedParameters(design, values);
                if (synced.missing.length) onNotice(`Missing: ${synced.missing.join(', ')}`);
                return synced.document;
              });
            }}
          >
            {t('cadHistoryDepth.syncLinked')}
          </Button>
        </div>
        <input
          ref={parameterFileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="Import parameters CSV file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importCsv(file, 'parameters');
            event.target.value = '';
          }}
        />
      </div>

      <div>
        <div className="mb-1 text-xs font-medium text-muted-foreground">Model parameters</div>
        <ul className="space-y-1">
          {modelParameters(design).map((entry) => (
            <li
              key={`${entry.featureId}.${entry.field}`}
              className="flex items-center gap-1 text-xs"
            >
              <Input
                aria-label={`Model parameter ${entry.featureName}.${entry.field} name`}
                className="h-6 w-32 text-xs"
                defaultValue={entry.name}
                onBlur={(event) =>
                  onChange({
                    ...design,
                    modelParameterNames: {
                      ...design.modelParameterNames,
                      [`${entry.featureId}.${entry.field}`]: event.target.value,
                    },
                  })
                }
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {entry.featureName}.{entry.field} = {entry.expression ?? entry.value}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

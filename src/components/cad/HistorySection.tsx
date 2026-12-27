import { Download, Plus, Star, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  configurationsFromCsv,
  configurationsToCsv,
  modelParameters,
  parametersFromCsv,
  parametersToCsv,
  snapshotConfiguration,
  sortParameters,
} from '@/lib/cad/history';
import type { CadDesign, CadParameterUnit } from '@/lib/cad-types';

/**
 * History sidebar section (Fusion parity §9): timeline marker,
 * feature groups, configurations (design table + CSV), parameters
 * (search/sort/favourites/units/comments + CSV), model parameters
 * with renames, and recompute warnings. All edits go through the
 * document; configuration/marker application runs server-side at
 * recompute, identically for agents via `cad.*` MCP tools.
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;

const UNITS: CadParameterUnit[] = ['mm', 'cm', 'm', 'in', 'deg', 'unitless'];

function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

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
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'value' | 'unit'>('name');
  const parameterFileRef = useRef<HTMLInputElement>(null);
  const configurationFileRef = useRef<HTMLInputElement>(null);
  const parameters = design.parameters ?? [];
  const configurations = design.configurations ?? [];
  const groups = design.featureGroups ?? [];
  const activeConfiguration = configurations.find((c) => c.id === design.activeConfigurationId);
  const marker = design.timelineMarker ?? design.features.length;

  const importCsv = async (file: File, kind: 'parameters' | 'configurations') => {
    try {
      const text = await file.text();
      if (kind === 'parameters') {
        onChange({ ...design, parameters: parametersFromCsv(text) });
      } else {
        const imported = configurationsFromCsv(text);
        onChange({
          ...design,
          configurations: imported,
          activeConfigurationId: imported[0]?.id,
        });
      }
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'CSV import failed');
    }
  };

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

      <div>
        <div className="mb-1 flex items-center justify-between text-xs font-medium text-muted-foreground">
          <span>Configurations</span>
          <span className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1 text-xs"
              onClick={() => {
                const configuration = snapshotConfiguration(
                  design,
                  uid('config'),
                  `Variant ${configurations.length + 1}`,
                );
                onChange({
                  ...design,
                  configurations: [...configurations, configuration],
                  activeConfigurationId: configuration.id,
                });
              }}
            >
              <Plus className="size-3" /> Variant
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1"
              aria-label="Export configurations CSV"
              onClick={() => downloadCsv('configurations.csv', configurationsToCsv(design))}
            >
              <Download className="size-3" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-1"
              aria-label="Import configurations CSV"
              onClick={() => configurationFileRef.current?.click()}
            >
              <Upload className="size-3" />
            </Button>
          </span>
        </div>
        <select
          aria-label="Active configuration"
          className="h-7 w-full rounded-md border border-border bg-background px-1 text-xs"
          value={design.activeConfigurationId ?? ''}
          onChange={(event) =>
            onChange({ ...design, activeConfigurationId: event.target.value || undefined })
          }
        >
          <option value="">Base design</option>
          {configurations.map((configuration) => (
            <option key={configuration.id} value={configuration.id}>
              {configuration.name}
              {configuration.partNumber ? ` (${configuration.partNumber})` : ''}
            </option>
          ))}
        </select>
        {activeConfiguration && (
          <div className="mt-1 space-y-1">
            <div className="flex items-center gap-1 text-xs">
              <Input
                aria-label="Configuration name"
                className="h-6 flex-1 text-xs"
                defaultValue={activeConfiguration.name}
                key={`name-${activeConfiguration.id}`}
                onBlur={(event) =>
                  onChange({
                    ...design,
                    configurations: configurations.map((entry) =>
                      entry.id === activeConfiguration.id
                        ? { ...entry, name: event.target.value }
                        : entry,
                    ),
                  })
                }
              />
              <Input
                aria-label="Part number"
                className="h-6 w-24 text-xs"
                placeholder="Part no."
                defaultValue={activeConfiguration.partNumber ?? ''}
                key={`pn-${activeConfiguration.id}`}
                onBlur={(event) =>
                  onChange({
                    ...design,
                    configurations: configurations.map((entry) =>
                      entry.id === activeConfiguration.id
                        ? { ...entry, partNumber: event.target.value || undefined }
                        : entry,
                    ),
                  })
                }
              />
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1"
                aria-label={`Delete configuration ${activeConfiguration.name}`}
                onClick={() =>
                  onChange({
                    ...design,
                    configurations: configurations.filter(
                      (entry) => entry.id !== activeConfiguration.id,
                    ),
                    activeConfigurationId: undefined,
                  })
                }
              >
                <Trash2 className="size-3" />
              </Button>
            </div>
            {parameters.map((parameter) => (
              <div
                key={parameter.name}
                className="flex items-center gap-2 text-xs text-muted-foreground"
              >
                <span className="w-24 shrink-0 truncate">{parameter.name}</span>
                <Input
                  type="number"
                  aria-label={`${activeConfiguration.name} ${parameter.name}`}
                  className="h-6 text-xs"
                  defaultValue={String(
                    activeConfiguration.parameterValues?.[parameter.name] ?? parameter.value,
                  )}
                  key={`${activeConfiguration.id}-${parameter.name}`}
                  onBlur={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    onChange({
                      ...design,
                      configurations: configurations.map((entry) =>
                        entry.id === activeConfiguration.id
                          ? {
                              ...entry,
                              parameterValues: {
                                ...entry.parameterValues,
                                [parameter.name]: value,
                              },
                            }
                          : entry,
                      ),
                    });
                  }}
                />
              </div>
            ))}
          </div>
        )}
        <input
          ref={configurationFileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="Import configurations CSV file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importCsv(file, 'configurations');
            event.target.value = '';
          }}
        />
      </div>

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
        </div>
        <ul className="space-y-1">
          {sortParameters(parameters, query, sortBy).map((parameter) => {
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
              </li>
            );
          })}
        </ul>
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

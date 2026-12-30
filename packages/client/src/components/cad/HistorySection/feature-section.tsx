/** Extracted from ../HistorySection.tsx (ratchet split): CAD history feature list section. Behavior preserved verbatim. */
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { NumericInput } from '@/components/numeric-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { configurationsToCsv } from '@/lib/cad/configurations-to-csv';
import { insertConfiguredInstance } from '@/lib/cad/insert-configured-instance';
import { snapshotConfiguration } from '@/lib/cad/snapshot-configuration';
import { downloadCsv } from './download-csv';
import { uid } from './uid';
import type { useHistorySection } from './use-history-section';

export function HistoryFeatureSection(
  props: Pick<
    ReturnType<typeof useHistorySection>,
    | 't'
    | 'run'
    | 'configurationFileRef'
    | 'parameters'
    | 'configurations'
    | 'activeConfiguration'
    | 'importCsv'
    | 'design'
    | 'onChange'
  >,
) {
  const {
    t,
    run,
    configurationFileRef,
    parameters,
    configurations,
    activeConfiguration,
    importCsv,
    design,
    onChange,
  } = props;
  return (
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
              <NumericInput
                id={`cad-config-${activeConfiguration.id}-${parameter.name}`}
                aria-label={`${activeConfiguration.name} ${parameter.name}`}
                step={0.01}
                className="h-6 text-xs"
                value={activeConfiguration.parameterValues?.[parameter.name] ?? parameter.value}
                key={`${activeConfiguration.id}-${parameter.name}`}
                onChange={(value) => {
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

          <div className="flex items-center gap-1 text-xs">
            <Input
              aria-label={t('cadHistoryDepth.material')}
              className="h-6 flex-1 text-xs"
              placeholder={t('cadHistoryDepth.material')}
              defaultValue={activeConfiguration.materialId ?? ''}
              key={`mat-${activeConfiguration.id}`}
              onBlur={(e) =>
                onChange({
                  ...design,
                  configurations: configurations.map((entry) =>
                    entry.id === activeConfiguration.id
                      ? { ...entry, materialId: e.target.value || undefined }
                      : entry,
                  ),
                })
              }
            />
            <Input
              aria-label={t('cadHistoryDepth.appearance')}
              className="h-6 flex-1 text-xs"
              placeholder={t('cadHistoryDepth.appearance')}
              defaultValue={activeConfiguration.appearanceId ?? ''}
              key={`app-${activeConfiguration.id}`}
              onBlur={(e) =>
                onChange({
                  ...design,
                  configurations: configurations.map((entry) =>
                    entry.id === activeConfiguration.id
                      ? { ...entry, appearanceId: e.target.value || undefined }
                      : entry,
                  ),
                })
              }
            />
          </div>
          {(design.components ?? []).map((instance) => (
            <div key={instance.id} className="flex items-center gap-1 text-xs">
              <span className="w-24 shrink-0 truncate text-muted-foreground">{instance.name}</span>
              <select
                aria-label={`${t('cadHistoryDepth.componentChoice')} ${instance.name}`}
                className="h-6 flex-1 rounded-md border border-border bg-background px-1 text-xs"
                value={activeConfiguration.componentChoices?.[instance.id] ?? instance.definitionId}
                onChange={(e) =>
                  onChange({
                    ...design,
                    configurations: configurations.map((entry) =>
                      entry.id === activeConfiguration.id
                        ? {
                            ...entry,
                            componentChoices: {
                              ...entry.componentChoices,
                              [instance.id]: e.target.value,
                            },
                          }
                        : entry,
                    ),
                  })
                }
              >
                {(design.componentDefinitions ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-1 text-xs"
            onClick={() =>
              run(
                () =>
                  insertConfiguredInstance(
                    design,
                    activeConfiguration.id,
                    uid('instance'),
                    `${activeConfiguration.name} instance`,
                  ).document,
              )
            }
          >
            {t('cadHistoryDepth.insertConfigured')}
          </Button>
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
  );
}

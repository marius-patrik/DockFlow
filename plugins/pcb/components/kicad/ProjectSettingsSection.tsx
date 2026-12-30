import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adoptUnscopedSimulationSetups } from '@/lib/kicad/adopt-unscoped-simulation-setups';
import { defaultNetClass, type GlobalConstraints } from '@/lib/kicad/board-setup';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { mergeSimulationSetups } from '@/lib/kicad/merge-simulation-setups';
import { defaultProject, parseProject, serializeProject } from '@/lib/kicad/project';
import {
  defaultNetClass,
  type GlobalConstraints,
} from '@dockflow/plugin-pcb/functions/board-setup';
import { downloadBoardFiles } from '@dockflow/plugin-pcb/functions/download-board-files';
  defaultProject,
  parseProject,
  serializeProject,
} from '@dockflow/plugin-pcb/functions/project';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { defaultNetClass, type GlobalConstraints } from '../../functions/board-setup';
import { downloadBoardFiles } from '../../functions/download-board-files';
import { defaultProject, parseProject, serializeProject } from '../../functions/project';
import {
  addFieldTemplate,
  moveFieldTemplate,
  type ProjectSettings,
  readProjectSettings,
  removeFieldTemplate,
  removeNetClass,
  upsertNetClass,
  validateProjectSettings,
  writeProjectSettings,
} from '@/lib/kicad/project-settings';
import { readProjectSimulationSetups } from '@/lib/kicad/read-project-simulation-setups';
import {
  parseSimulationSetupsByProject,
  type SimulationSetupsByProject,
} from '@/lib/kicad/simulation-setups-by-project';
  KICAD_SIMULATION_SETUPS_PROJECT_FILE_MIRROR_KEY,
  parseSimulationSetupsInProjectFile,
} from '@/lib/kicad/simulation-setups-project-file-settings';
import type { SimulationSetup } from '@/lib/kicad/spice';
import { withSimulationSetupsForProject } from '@/lib/kicad/with-simulation-setups-for-project';
import { readSyncedSetting } from '@/lib/profile-sync/read-synced-setting';
  KICAD_SIMULATION_SETUPS_IN_PROJECT_FILE_KEY,
  KICAD_SIMULATION_SETUPS_KEY,
} from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';
} from '@dockflow/plugin-pcb/functions/project-settings';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
} from '../../functions/project-settings';

const CONSTRAINT_LABELS: Array<[keyof GlobalConstraints, string]> = [
  ['minClearance', 'minClearance'],
  ['minTrackWidth', 'minTrackWidth'],
  ['minViaDiameter', 'minViaDiameter'],
  ['minViaDrill', 'minViaDrill'],
  ['minAnnularRing', 'minAnnularRing'],
  ['holeToHole', 'holeToHole'],
  ['copperToEdge', 'copperToEdge'],
  ['silkClearance', 'silkClearance'],
  ['minTextHeight', 'minTextHeight'],
  ['minTextThickness', 'minTextThickness'],
  ['maxDiffPairSkewMm', 'maxDiffPairSkew'],
];

const lines = (value: string[]) => value.join('\n');
const fromLines = (value: string) => value.split('\n');

/**
 * Project settings section (slice 39): project net classes, board
 * constraints, text/graphics defaults, field name templates,
 * simulation/3D search paths, pinned libraries and the named
 * simulation setups, persisted by importing/exporting the real
 * `.kicad_pro` document. Setups bridge the project file and the
 * per-account per-project synced record the Simulation panel saves
 * to: export embeds the current project's setups, import adopts
 * the file's setups back (toggleable per account, default on).
 */
export function ProjectSettingsSection({
  projectName,
  accountKey,
  projectKey,
}: {
  projectName: string;
  accountKey: string;
  /** Root schematic uuid: the project identity setups scope to. */
  projectKey: string;
}) {
  const { t } = useTranslation();
  const setupKey = `dockflow-kicad-sim-setups-${accountKey}`;
  const readSetupsByProject = (): SimulationSetupsByProject =>
    adoptUnscopedSimulationSetups(
      readSyncedSetting(KICAD_SIMULATION_SETUPS_KEY, setupKey, parseSimulationSetupsByProject) ??
        {},
      projectKey,
    );
  const currentSetups = (): SimulationSetup[] => readSetupsByProject()[projectKey] ?? [];
  const [setupsInProjectFile, setSetupsInProjectFile] = useState<boolean>(
    () =>
      readSyncedSetting(
        KICAD_SIMULATION_SETUPS_IN_PROJECT_FILE_KEY,
        KICAD_SIMULATION_SETUPS_PROJECT_FILE_MIRROR_KEY,
        parseSimulationSetupsInProjectFile,
      ) ?? true,
  );
  const [project, setProject] = useState(() => defaultProject(projectName || 'my-board'));
  const [settings, setSettings] = useState<ProjectSettings>(() => ({
    ...readProjectSettings(defaultProject(projectName || 'my-board')),
    simulationSetups: setupsInProjectFile ? currentSetups() : [],
  }));
  const [newClass, setNewClass] = useState('');
  const [newField, setNewField] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const problems = useMemo(() => validateProjectSettings(settings), [settings]);

  const apply = (result: { settings: ProjectSettings; message: string }) => {
    setSettings(result.settings);
    setNotice(result.message);
  };

  const importProject = async (file: File) => {
    try {
      const parsed = parseProject(await file.text(), projectName || 'my-board');
      const imported = readProjectSettings(parsed);
      setProject(parsed);
      if (setupsInProjectFile && imported.simulationSetups.length > 0) {
        // The file's setups adopt into this project's synced record
        // (file wins name collisions, account-only setups survive),
        // so the Simulation panel restores them for this project.
        const byProject = readSetupsByProject();
        const merged = mergeSimulationSetups(
          byProject[projectKey] ?? [],
          imported.simulationSetups,
        );
        writeSyncedSetting(
          KICAD_SIMULATION_SETUPS_KEY,
          setupKey,
          withSimulationSetupsForProject(byProject, projectKey, merged),
        );
        setSettings({ ...imported, simulationSetups: merged });
        setNotice(
          `${t('kicadProjectSettings.imported', { name: parsed.name })} — ${t(
            'kicadProjectSettings.importedSetups',
            { count: imported.simulationSetups.length },
          )}`,
        );
      } else {
        setSettings(imported);
        setNotice(t('kicadProjectSettings.imported', { name: parsed.name }));
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
    }
  };

  const exportProject = () => {
    // Toggle on: the current project's synced setups (Simulation
    // panel saves win name collisions) embed in the file. Toggle
    // off: the document's own setups stay as they are and no
    // account setups are written into the file.
    const simulationSetups = setupsInProjectFile
      ? mergeSimulationSetups(settings.simulationSetups, currentSetups())
      : readProjectSimulationSetups(project);
    const written = writeProjectSettings(project, { ...settings, simulationSetups });
    setSettings({ ...settings, simulationSetups });
    downloadBoardFiles([
      { filename: `${written.name}.kicad_pro`, content: serializeProject(written) },
    ]);
    setNotice(t('kicadProjectSettings.exported', { name: written.name }));
  };

  const toggleSetupsInProjectFile = (next: boolean) => {
    setSetupsInProjectFile(next);
    writeSyncedSetting(
      KICAD_SIMULATION_SETUPS_IN_PROJECT_FILE_KEY,
      KICAD_SIMULATION_SETUPS_PROJECT_FILE_MIRROR_KEY,
      next,
    );
    if (next) {
      setSettings((current) => ({
        ...current,
        simulationSetups: mergeSimulationSetups(current.simulationSetups, currentSetups()),
      }));
    }
  };

  return (
    <section className="space-y-3">
      <h3 className="font-medium">{t('kicadProjectSettings.title')}</h3>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
          {t('kicadProjectSettings.import')}
        </Button>
        <Button size="sm" onClick={exportProject}>
          {t('kicadProjectSettings.export')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".kicad_pro,application/json"
          className="hidden"
          aria-label={t('kicadProjectSettings.import')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importProject(file);
            event.target.value = '';
          }}
        />
      </div>
      {notice ? <p className="text-muted-foreground">{notice}</p> : null}
      {problems.length ? (
        <ul className="list-disc ps-5 text-destructive">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      <div className="space-y-2">
        <h4 className="font-medium">{t('kicadProjectSettings.netClasses')}</h4>
        {settings.netClasses.map((cls) => (
          <div key={cls.name} className="flex flex-wrap items-end gap-2">
            <span className="w-28 font-medium">{cls.name}</span>
            {(
              [
                ['clearance', 'clearance'],
                ['trackWidth', 'trackWidth'],
                ['viaDiameter', 'viaDiameter'],
                ['viaDrill', 'viaDrill'],
                ['diffPairWidth', 'diffPairWidth'],
                ['diffPairGap', 'diffPairGap'],
                ['priority', 'priority'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex flex-col gap-0.5 text-xs">
                {t(`kicadProjectSettings.${label}`)}
                <NumericInput
                  id={`kicad-net-class-${cls.name}-${key}`}
                  value={cls[key]}
                  onChange={(value) =>
                    setSettings(
                      upsertNetClass(settings, {
                        ...cls,
                        [key]: key === 'priority' ? Math.trunc(value) : value,
                      }).settings,
                    )
                  }
                />
              </div>
            ))}
            {cls.name !== 'Default' ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => apply(removeNetClass(settings, cls.name))}
              >
                {t('kicadProjectSettings.removeNetClass')}
              </Button>
            ) : null}
          </div>
        ))}
        <div className="flex gap-2">
          <Input
            aria-label={t('kicadProjectSettings.newNetClass')}
            value={newClass}
            onChange={(event) => setNewClass(event.target.value)}
            className="w-44"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              apply(upsertNetClass(settings, defaultNetClass(newClass.trim())));
              setNewClass('');
            }}
          >
            {t('kicadProjectSettings.addNetClass')}
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="font-medium">{t('kicadProjectSettings.constraints')}</h4>
        <div className="flex flex-wrap gap-2">
          {CONSTRAINT_LABELS.map(([key, label]) => (
            <div key={key} className="flex flex-col gap-0.5 text-xs">
              {t(`kicadProjectSettings.${label}`)}
              <NumericInput
                id={`kicad-constraint-${key}`}
                value={settings.constraints[key]}
                onChange={(value) =>
                  setSettings({
                    ...settings,
                    constraints: { ...settings.constraints, [key]: Math.max(0, value) },
                  })
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="font-medium">{t('kicadProjectSettings.textDefaults')}</h4>
        <div className="flex flex-wrap gap-2">
          <div className="flex flex-col gap-0.5 text-xs">
            {t('kicadProjectSettings.schematicTextSize')}
            <NumericInput
              id="kicad-schematic-text-size"
              value={settings.schematicDefaults.textSizeMm}
              onChange={(value) =>
                setSettings({
                  ...settings,
                  schematicDefaults: { ...settings.schematicDefaults, textSizeMm: value },
                })
              }
            />
          </div>
          <div className="flex flex-col gap-0.5 text-xs">
            {t('kicadProjectSettings.schematicLineThickness')}
            <NumericInput
              id="kicad-schematic-line-thickness"
              value={settings.schematicDefaults.lineThickness}
              onChange={(value) =>
                setSettings({
                  ...settings,
                  schematicDefaults: { ...settings.schematicDefaults, lineThickness: value },
                })
              }
            />
          </div>
          <div className="flex flex-col gap-0.5 text-xs">
            {t('kicadProjectSettings.boardTextSize')}
            <NumericInput
              id="kicad-board-text-size"
              value={settings.boardDefaults.textSizeMm}
              onChange={(value) =>
                setSettings({
                  ...settings,
                  boardDefaults: { ...settings.boardDefaults, textSizeMm: value },
                })
              }
            />
          </div>
          <div className="flex flex-col gap-0.5 text-xs">
            {t('kicadProjectSettings.boardLineWidth')}
            <NumericInput
              id="kicad-board-line-width"
              value={settings.boardDefaults.lineWidthMm}
              onChange={(value) =>
                setSettings({
                  ...settings,
                  boardDefaults: { ...settings.boardDefaults, lineWidthMm: value },
                })
              }
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="font-medium">{t('kicadProjectSettings.fieldTemplates')}</h4>
        <ul className="space-y-1">
          {settings.fieldTemplates.map((template) => (
            <li key={template.name} className="flex items-center gap-2">
              <span className="w-36">{template.name}</span>
              {template.builtin ? (
                <span className="text-muted-foreground text-xs">
                  {t('kicadProjectSettings.builtin')}
                </span>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => apply(moveFieldTemplate(settings, template.name, -1))}
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => apply(moveFieldTemplate(settings, template.name, 1))}
                  >
                    ↓
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => apply(removeFieldTemplate(settings, template.name))}
                  >
                    {t('kicadProjectSettings.removeFieldTemplate')}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Input
            aria-label={t('kicadProjectSettings.newFieldTemplate')}
            value={newField}
            onChange={(event) => setNewField(event.target.value)}
            className="w-44"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              apply(addFieldTemplate(settings, newField));
              setNewField('');
            }}
          >
            {t('kicadProjectSettings.addFieldTemplate')}
          </Button>
        </div>
      </div>

      {(
        [
          ['spiceLibraryPaths', 'spicePaths'],
          ['modelSearchPaths', 'modelPaths'],
          ['pinnedSymbolLibs', 'pinnedSymbolLibs'],
          ['pinnedFootprintLibs', 'pinnedFootprintLibs'],
        ] as const
      ).map(([key, label]) => (
        <div key={key} className="flex flex-col gap-1">
          <span className="font-medium">{t(`kicadProjectSettings.${label}`)}</span>
          <textarea
            aria-label={t(`kicadProjectSettings.${label}`)}
            className="min-h-16 rounded border bg-transparent p-2 font-mono text-xs"
            value={lines(settings[key])}
            onChange={(event) => setSettings({ ...settings, [key]: fromLines(event.target.value) })}
          />
        </div>
      ))}
      <div className="flex flex-col gap-1">
        <span className="font-medium">{t('kicadProjectSettings.spiceCommand')}</span>
        <Input
          aria-label={t('kicadProjectSettings.spiceCommand')}
          value={settings.spiceExternalCommand}
          onChange={(event) =>
            setSettings({ ...settings, spiceExternalCommand: event.target.value })
          }
        />
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={setupsInProjectFile}
          onChange={(event) => toggleSetupsInProjectFile(event.target.checked)}
        />
        {t('kicadProjectSettings.simulationSetupsInProjectFile')}
      </label>
      <p className="text-muted-foreground">
        {t('kicadProjectSettings.simulationSetups', {
          names: settings.simulationSetups.map((setup) => setup.name).join(', ') || '—',
        })}
      </p>
    </section>
  );
}

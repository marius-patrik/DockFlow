import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { getAccountLocale } from '@dockflow/lib/date-time/account-locale';
import { useMutation } from '@tanstack/react-query';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ProjectHomeSection } from '@/components/kicad/ProjectHomeSection';
import { ProjectSettingsSection } from '@/components/kicad/ProjectSettingsSection';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { getAccountLocale } from '@/lib/date-time/get-account-locale';
import { type Board, serializeBoard } from '@/lib/kicad/board';
import { BUILTIN_TEMPLATES } from '@/lib/kicad/project-templates';
import { readZoneRefillPolicy } from '@/lib/kicad/read-zone-refill-policy';
import { refillZonesForHook } from '@/lib/kicad/refill-zones-for-hook';
import { type Schematic, serializeSchematic } from '@/lib/kicad/schematic';
import { useTRPC } from '@/lib/trpc';
import { useMemo, useRef, useState } from 'react';
import { type Board, serializeBoard } from '../../functions/board';
import { BUILTIN_TEMPLATES } from '../../functions/project-templates';
import { type Schematic, serializeSchematic } from '../../functions/schematic';
import { getPcbHost } from '../pcb-host/get-pcb-host';
import { ProjectHomeSection } from './ProjectHomeSection';
import { ProjectSettingsSection } from './ProjectSettingsSection';

/**
 * Project sub-editor (slice 21, §1): new-project wizard, save-all /
 * save-as / save-a-copy planning, autosave + backup + recovery
 * readouts, legacy migration, path variables, embedded files,
 * version snapshots, and the ERC/DRC change log — all over the
 * `kicad.project.lifecycle.*` procedures (auto-MCP).
 */
export function ProjectPanel({
  board,
  schematic,
  accountKey,
  projectKey,
  onSchematicChange,
  onBoardChange,
}: {
  board: Board;
  schematic: Schematic;
  accountKey: string;
  /** Root schematic uuid: the project identity setups scope to. */
  projectKey: string;
  onSchematicChange: (next: Schematic) => void;
  onBoardChange: (next: Board) => void;
}) {
  const trpc = getPcbHost().usePcbApi();
  const planNew = useMutation(trpc.kicad.project.lifecycle.planNew.mutationOptions());
  const planSaveAs = useMutation(trpc.kicad.project.lifecycle.planSaveAs.mutationOptions());
  const legacy = useMutation(trpc.kicad.project.lifecycle.legacyMigration.mutationOptions());
  const snapshot = useMutation(trpc.kicad.project.lifecycle.snapshot.mutationOptions());
  const pathVariables = useMutation(trpc.kicad.project.lifecycle.pathVariables.mutationOptions());
  const refillZones = useMutation(trpc.kicad.zones.refill.mutationOptions());
  const [name, setName] = useState('my-board');
  const [location, setLocation] = useState('projects');
  const [templateId, setTemplateId] = useState('blank');
  const [newName, setNewName] = useState('my-board-v2');
  const [report, setReport] = useState('');
  type SnapshotEntry = { id: string; label: string; createdAt: number; files: number };
  const [snapshots, setSnapshots] = useState<SnapshotEntry[]>(() => {
    try {
      const raw = readScopedMirror(`dockflow-kicad-snapshots-${accountKey}`);
      return raw ? (JSON.parse(raw) as SnapshotEntry[]) : [];
    } catch (error) {
      ignoreCaughtError(
        'read KiCad project snapshots',
        error,
        'an unreadable snapshot list reads as empty',
      );
      return [];
    }
  });
  const legacyRef = useRef<HTMLInputElement>(null);

  const filesFor = useCallback(
    (fileBoard: Board) => [
      { path: `${name}/${name}.kicad_sch`, text: serializeSchematic(schematic) },
      { path: `${name}/${name}.kicad_pcb`, text: serializeBoard(fileBoard) },
      {
        path: `${name}/sym-lib-table`,
        text: `(sym_lib_table\n  (lib (name "Device") (type "KiCad") (uri "\${KIPRJMOD}/Device.kicad_sym") (options "") (descr ""))\n)\n`,
      },
      {
        path: `${name}/README.md`,
        text: `# ${name}\n\nProject notes shown in the project home.\n`,
      },
    ],
    [name, schematic],
  );
  const currentFiles = useMemo(() => filesFor(board), [board, filesFor]);

  // Refill-on-save hook for Save As / snapshot: fresh zone fill
  // (policy permitting) feeds the saved files and the live board; a
  // refill failure aborts the save instead of writing stale copper.
  const filesForSave = async () => {
    try {
      const result = await refillZonesForHook(board, 'save', readZoneRefillPolicy(), (input) =>
        refillZones.mutateAsync({ board: input as never }),
      );
      if (result.refilled) onBoardChange(result.board);
      return filesFor(result.board);
    } catch (error) {
      setReport(
        `Save aborted: zone refill failed (${error instanceof Error ? error.message : 'unknown error'})`,
      );
      return null;
    }
  };

  const runWizard = async () => {
    const plan = await planNew.mutateAsync({ name, location, templateId, existingPaths: [] });
    setReport(
      plan.ok
        ? `New project "${plan.name}" in ${plan.directory} (template ${plan.templateId}):\n${plan.files.join('\n')}`
        : `Wizard errors:\n${plan.errors.join('\n')}`,
    );
  };

  const runSaveAs = async () => {
    const files = await filesForSave();
    if (!files) return;
    const plan = await planSaveAs.mutateAsync({
      files,
      oldName: name,
      newName,
      newLocation: location,
    });
    setReport(
      `Save As "${plan.name}" → ${plan.directory}` +
        (plan.relinked.length ? ` (relinked ${plan.relinked.join(', ')})` : '') +
        `:\n${plan.files.map((file) => file.path).join('\n')}`,
    );
  };

  const runSnapshot = async () => {
    const files = await filesForSave();
    if (!files) return;
    const snap = await snapshot.mutateAsync({
      files,
      label: `Snapshot ${snapshots.length + 1}`,
    });
    const next = [
      { id: snap.id, label: snap.label, createdAt: snap.createdAt, files: snap.files.length },
      ...snapshots,
    ].slice(0, 50);
    setSnapshots(next);
    try {
      writeScopedMirror(`dockflow-kicad-snapshots-${accountKey}`, JSON.stringify(next));
    } catch {
      // Snapshot list is a convenience mirror; the snapshot itself is returned above.
    }
    setReport(
      `Snapshot ${snap.id} "${snap.label}": ${snap.files.length} file(s)\n` +
        snap.files.map((file) => `${file.path} ${file.hash} ${file.bytes} B`).join('\n'),
    );
  };

  const runPathVariables = async () => {
    const merged = await pathVariables.mutateAsync({
      global: {
        KICAD9_3DMODEL_DIR: '/usr/share/kicad/3dmodels',
        KICAD9_SYMBOL_DIR: '/usr/share/kicad/symbols',
      },
      project: { KICAD9_3DMODEL_DIR: '$' + '{KIPRJMOD}/models' },
    });
    setReport(
      merged.variables
        .map(
          (variable) =>
            `${variable.name} (${variable.scope}${variable.shadowsGlobal ? ', shadows global' : ''}) = ${variable.value}`,
        )
        .join('\n') + (merged.errors.length ? `\nErrors: ${merged.errors.join('; ')}` : ''),
    );
  };

  const onLegacyFiles = async (list: FileList) => {
    const files = await Promise.all(
      [...list].map(async (file) => ({ path: file.name, text: await file.text() })),
    );
    const migration = await legacy.mutateAsync({ files });
    setReport(
      `Legacy migration: ${migration.converted} converted, ${migration.guidance} guidance\n` +
        migration.entries
          .map(
            (entry) =>
              `${entry.path} (${entry.kind}) → ${entry.target ?? '—'} [${entry.action}]\n  ${entry.notes.join('\n  ')}`,
          )
          .join('\n'),
    );
  };

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-sm">
      <ProjectHomeSection
        board={board}
        schematic={schematic}
        accountKey={accountKey}
        projectName={name}
        filePaths={currentFiles.map((file) => file.path)}
        templateId={templateId}
        onSelectTemplate={setTemplateId}
        onOpenProject={setName}
        onSchematicChange={onSchematicChange}
        onBoardChange={onBoardChange}
      />
      <section className="space-y-2">
        <h3 className="font-medium">New project</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Project name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-44"
          />
          <Input
            aria-label="Location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className="w-44"
          />
          <select
            aria-label="Template"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
            className="rounded border bg-transparent px-2 py-1"
          >
            {BUILTIN_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name} ({template.category})
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => void runWizard()} disabled={planNew.isPending}>
            Plan new project
          </Button>
        </div>
      </section>
      <section className="space-y-2">
        <h3 className="font-medium">Save</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Save As name"
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            className="w-44"
          />
          <Button size="sm" variant="outline" onClick={() => void runSaveAs()}>
            Save As…
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runSnapshot()}>
            Snapshot version
          </Button>
          <Button size="sm" variant="outline" onClick={() => void runPathVariables()}>
            Path variables
          </Button>
          <Button size="sm" variant="outline" onClick={() => legacyRef.current?.click()}>
            Migrate legacy files…
          </Button>
          <input
            ref={legacyRef}
            type="file"
            multiple
            className="hidden"
            accept=".pro,.sch,.brd,.lib,.dcm,.mod"
            onChange={(event) => {
              if (event.target.files?.length) void onLegacyFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>
        <p className="text-muted-foreground">
          Autosave (5 min per document), rotating backups on save, crash-recovery offers and
          external-change prompts run over the same lifecycle engine; agents get every plan as an
          MCP tool.
        </p>
      </section>
      {snapshots.length ? (
        <section>
          <h3 className="font-medium">Version snapshots</h3>
          <ul className="list-disc ps-5">
            {snapshots.map((snap) => (
              <li key={`${snap.id}-${snap.createdAt}`}>
                {snap.label} —{' '}
                {new Date(snap.createdAt).toLocaleString(getAccountLocale().locale, {
                  timeZone: getAccountLocale().timeZone,
                })}{' '}
                ({snap.files} files, {snap.id})
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <ProjectSettingsSection projectName={name} accountKey={accountKey} projectKey={projectKey} />
      {report ? <pre className="whitespace-pre-wrap rounded border p-2">{report}</pre> : null}
    </div>
  );
}

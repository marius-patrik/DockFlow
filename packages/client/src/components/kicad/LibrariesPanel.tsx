import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { applyPcmPlan } from '@/lib/kicad/apply-pcm-plan';
import { checkLibraryIntegrity } from '@/lib/kicad/check-library-integrity';
import { checkPcmUpdates } from '@/lib/kicad/check-pcm-updates';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import type {
  InstalledPackage,
  LibraryKind,
  LibraryScope,
  LibraryTableEntry,
  PcmPackage,
  UsageState,
} from '@/lib/kicad/library-manager';
import { officialLibraryIndex } from '@/lib/kicad/official-library-index';
import { parseLibraryTable } from '@/lib/kicad/parse-library-table';
import { parsePcmRepository } from '@/lib/kicad/parse-pcm-repository';
import { planPcmOperation } from '@/lib/kicad/plan-pcm-operation';
import { recordRecent } from '@/lib/kicad/record-recent';
import { removeLibraryEntry } from '@/lib/kicad/remove-library-entry';
import { resolveLibraryTables } from '@/lib/kicad/resolve-library-tables';
import { serializeLibraryTable } from '@/lib/kicad/serialize-library-table';
import { toggleFavourite } from '@/lib/kicad/toggle-favourite';
import { upsertLibraryEntry } from '@/lib/kicad/upsert-library-entry';
import { useTRPC } from '@/lib/trpc';

/**
 * Libraries + Content Manager sub-editor (slice 17, §11): unified
 * symbol/footprint catalogue search with parametric field filters,
 * favourites/recent, global vs project library tables with integrity
 * check, PCM repository browse/install/update/remove, and legacy
 * .lib/.mod migration. Table/PCM/usage state persists per account in
 * localStorage; catalogue search and URL fetches run server-side.
 */
export function LibrariesPanel({ accountKey }: { accountKey: string }) {
  const trpc = useTRPC();
  const storageKey = `dockflow-kicad-libraries-${accountKey}`;
  const [state, setState] = useState<{
    entries: LibraryTableEntry[];
    installed: InstalledPackage[];
    usage: UsageState;
  }>(() => {
    try {
      const raw = readScopedMirror(storageKey);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fresh state below */
    }
    return {
      entries: officialLibraryIndex(),
      installed: [],
      usage: { favourites: [], recent: [] },
    };
  });
  const save = (next: typeof state) => {
    setState(next);
    writeScopedMirror(storageKey, JSON.stringify(next));
  };
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'all' | LibraryKind>('all');
  const [fieldFilter, setFieldFilter] = useState('');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [nickname, setNickname] = useState('');
  const [uri, setUri] = useState('');
  const [entryKind, setEntryKind] = useState<LibraryKind>('symbol');
  const [entryScope, setEntryScope] = useState<LibraryScope>('project');
  const [repoUrl, setRepoUrl] = useState('');
  const [packages, setPackages] = useState<PcmPackage[]>([]);
  const [status, setStatus] = useState('');
  const tableFileRef = useRef<HTMLInputElement>(null);
  const legacyFileRef = useRef<HTMLInputElement>(null);

  const fields = useMemo(() => {
    const match = fieldFilter.match(/^([^=]+)=(.+)$/);
    return match ? { [(match[1] ?? '').trim()]: (match[2] ?? '').trim() } : undefined;
  }, [fieldFilter]);
  const search = useQuery(
    trpc.kicad.libraries.search.queryOptions({
      query,
      usage: state.usage,
      kind: kind === 'all' ? undefined : kind,
      fields,
      favouritesOnly: favouritesOnly || undefined,
    }),
  );
  const fetchRepository = useMutation(trpc.kicad.libraries.fetchRepository.mutationOptions());
  const migrateLegacy = useMutation(trpc.kicad.libraries.migrateLegacy.mutationOptions());

  const global = state.entries.filter((entry) => entry.scope === 'global');
  const project = state.entries.filter((entry) => entry.scope === 'project');
  const { effective, shadowed } = resolveLibraryTables(global, project);
  const issues = checkLibraryIntegrity(state.entries);
  const updates = checkPcmUpdates(state.installed, packages);

  const addEntry = () => {
    if (!nickname.trim() || !uri.trim()) return;
    save({
      ...state,
      entries: upsertLibraryEntry(state.entries, {
        nickname: nickname.trim(),
        uri: uri.trim(),
        type: 'KiCad',
        options: '',
        description: '',
        visible: true,
        kind: entryKind,
        scope: entryScope,
      }),
    });
    setNickname('');
    setUri('');
  };

  const importTable = async (file: File) => {
    try {
      const parsed = parseLibraryTable(
        await file.text(),
        file.name.startsWith('fp-') ? 'footprint' : 'symbol',
        'project',
      );
      save({
        ...state,
        entries: parsed.reduce(
          (entries, entry) => upsertLibraryEntry(entries, entry),
          state.entries,
        ),
      });
      setStatus(`Imported ${parsed.length} project librar${parsed.length === 1 ? 'y' : 'ies'}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Library table import failed');
    }
  };

  const loadRepository = async () => {
    try {
      const result = await fetchRepository.mutateAsync({ url: repoUrl });
      setPackages(result.packages);
      setStatus(
        `${result.packages.length} package(s)${result.errors.length ? `, ${result.errors.length} skipped` : ''}`,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Repository fetch failed');
    }
  };

  const importLegacy = async (file: File) => {
    try {
      const result = await migrateLegacy.mutateAsync({
        text: await file.text(),
        format: file.name.toLowerCase().endsWith('.mod') ? 'mod' : 'lib',
      });
      setStatus(result.report.join(' '));
      downloadBoardFiles([
        { filename: 'legacy-migration.json', content: JSON.stringify(result, null, 2) },
      ]);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Legacy migration failed');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Catalogue</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search symbols, footprints, MPN, keywords…"
            aria-label="Search catalogue"
            className="w-72"
          />
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as typeof kind)}
            aria-label="Catalogue kind"
            className="h-9 rounded-md border bg-background px-2 text-sm"
          >
            <option value="all">Symbols + footprints</option>
            <option value="symbol">Symbols</option>
            <option value="footprint">Footprints</option>
          </select>
          <Input
            value={fieldFilter}
            onChange={(event) => setFieldFilter(event.target.value)}
            placeholder="Field filter, e.g. Value=1k..10k"
            aria-label="Parametric field filter"
            className="w-56"
          />
          <Button
            size="sm"
            variant={favouritesOnly ? 'default' : 'ghost'}
            onClick={() => setFavouritesOnly(!favouritesOnly)}
          >
            Favourites
          </Button>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-1">
          {(search.data ?? []).slice(0, 60).map((item) => (
            <div
              key={item.libId}
              className="flex items-start gap-1 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Button
                variant="plain"
                size="none"
                type="button"
                className="min-w-0 flex-1 text-start"
                onClick={() =>
                  save({ ...state, usage: recordRecent(state.usage, item.libId, Date.now()) })
                }
              >
                <span className="block truncate text-sm font-medium">{item.libId}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.description || item.keywords || item.kind}
                  {item.datasheet ? ' · datasheet' : ''}
                  {item.model3d ? ' · 3D model' : ''}
                </span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Favourite ${item.libId}`}
                onClick={() => save({ ...state, usage: toggleFavourite(state.usage, item.libId) })}
              >
                {item.favourite ? '★' : '☆'}
              </Button>
            </div>
          ))}
        </div>
        {search.isPending ? <p className="text-xs text-muted-foreground">Searching…</p> : null}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">
          Library tables ({effective.length} effective
          {shadowed.length ? `, ${shadowed.length} global shadowed by project` : ''})
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="Nickname"
            aria-label="Library nickname"
            className="w-40"
          />
          <Input
            value={uri}
            onChange={(event) => setUri(event.target.value)}
            placeholder="URI / path / git URL"
            aria-label="Library URI"
            className="w-72"
          />
          <select
            value={entryKind}
            onChange={(event) => setEntryKind(event.target.value as LibraryKind)}
            aria-label="Library kind"
            className="h-9 rounded-md border bg-background px-2 text-sm"
          >
            <option value="symbol">Symbol</option>
            <option value="footprint">Footprint</option>
          </select>
          <select
            value={entryScope}
            onChange={(event) => setEntryScope(event.target.value as LibraryScope)}
            aria-label="Library scope"
            className="h-9 rounded-md border bg-background px-2 text-sm"
          >
            <option value="project">Project</option>
            <option value="global">Global</option>
          </select>
          <Button size="sm" onClick={addEntry}>
            Add library
          </Button>
          <Button size="sm" variant="ghost" onClick={() => tableFileRef.current?.click()}>
            Import table…
          </Button>
          <input
            ref={tableFileRef}
            type="file"
            accept=".kicad_sym,.pretty"
            className="hidden"
            aria-label="Import library table file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importTable(file);
              event.target.value = '';
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              downloadBoardFiles([
                {
                  filename: 'sym-lib-table',
                  content: serializeLibraryTable(project, 'symbol'),
                },
                { filename: 'fp-lib-table', content: serializeLibraryTable(project, 'footprint') },
              ])
            }
          >
            Export project tables
          </Button>
          <Button size="sm" variant="ghost" onClick={() => legacyFileRef.current?.click()}>
            Migrate legacy .lib/.mod…
          </Button>
          <input
            ref={legacyFileRef}
            type="file"
            accept=".lib,.mod"
            className="hidden"
            aria-label="Migrate legacy library file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importLegacy(file);
              event.target.value = '';
            }}
          />
        </div>
        {issues.length ? (
          <ul className="text-xs text-destructive">
            {issues.map((issue) => (
              <li key={`${issue.nickname}-${issue.severity}-${issue.message}`}>
                {issue.severity}: {issue.nickname} — {issue.message}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Integrity check clean.</p>
        )}
        <div className="max-h-56 overflow-y-auto rounded-md border">
          {effective.map((entry) => (
            <div
              key={`${entry.scope}:${entry.kind}:${entry.nickname}`}
              className="flex items-center gap-2 border-b px-2 py-1 text-sm last:border-b-0"
            >
              <span className="w-44 truncate font-medium">{entry.nickname}</span>
              <span className="w-24 text-xs text-muted-foreground">
                {entry.kind} · {entry.scope}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {entry.uri}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  save({
                    ...state,
                    entries: upsertLibraryEntry(state.entries, {
                      ...entry,
                      visible: !entry.visible,
                    }),
                  })
                }
              >
                {entry.visible ? 'Visible' : 'Hidden'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  save({
                    ...state,
                    entries: removeLibraryEntry(
                      state.entries,
                      entry.kind,
                      entry.scope,
                      entry.nickname,
                    ),
                  })
                }
              >
                Remove
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Plugin and Content Manager</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={repoUrl}
            onChange={(event) => setRepoUrl(event.target.value)}
            placeholder="PCM repository metadata URL (JSON)"
            aria-label="PCM repository URL"
            className="w-96"
          />
          <Button size="sm" onClick={() => void loadRepository()} disabled={!repoUrl}>
            Browse repository
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const sample = parsePcmRepository(
                JSON.stringify({
                  packages: [
                    {
                      identifier: 'org.dockflow.example-symbols',
                      name: 'Example Symbols',
                      description: 'Sample PCM package',
                      type: 'symbol',
                      author: { name: 'Dockflow' },
                      license: 'CC-BY-SA-4.0',
                      versions: [{ version: '1.0.0', kicad_version: '8.0' }],
                    },
                  ],
                }),
              );
              setPackages(sample.packages);
              setStatus('Sample repository loaded');
            }}
          >
            Load sample
          </Button>
          {updates.length ? (
            <span className="text-xs text-muted-foreground">
              {updates.length} update(s) available
            </span>
          ) : null}
        </div>
        {packages.map((pkg) => {
          const plan = planPcmOperation(state.installed, pkg);
          const installed = state.installed.find((entry) => entry.identifier === pkg.identifier);
          return (
            <div
              key={pkg.identifier}
              className="flex items-center gap-2 inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {pkg.name} <span className="text-xs text-muted-foreground">({pkg.type})</span>
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {pkg.description} · {pkg.licence || 'no licence stated'} ·{' '}
                  {pkg.versions.map((version) => version.version).join(', ')}
                  {installed ? ` · installed ${installed.version}` : ''}
                </span>
              </span>
              <Button
                size="sm"
                disabled={plan.action === 'none' || !plan.compatible}
                onClick={() =>
                  save({
                    ...state,
                    installed: applyPcmPlan(state.installed, pkg, plan, Date.now()),
                  })
                }
              >
                {plan.action === 'update'
                  ? `Update to ${plan.toVersion}`
                  : plan.action === 'install'
                    ? `Install ${plan.toVersion}`
                    : 'Installed'}
              </Button>
              {installed ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    save({
                      ...state,
                      installed: applyPcmPlan(
                        state.installed,
                        pkg,
                        planPcmOperation(state.installed, pkg, { remove: true }),
                        Date.now(),
                      ),
                    })
                  }
                >
                  Remove
                </Button>
              ) : null}
            </div>
          );
        })}
      </section>
      {status ? <p className="text-xs text-muted-foreground">{status}</p> : null}
    </div>
  );
}

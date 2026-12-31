import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { Board } from '../../functions/board';
import { downloadBoardFiles } from '../../functions/download-board-files';
import type { Schematic } from '../../functions/schematic';
import {
  CLI_COMMANDS,
  EXAMPLE_SCRIPTS,
  PCBNEW_API_SURFACE,
  scanScriptSafety,
} from '../../functions/scripting';
import { getPcbHost } from '../pcb-host/get-pcb-host';

/**
 * Scripting sub-editor (slice 18, §12): Python console over the
 * sandboxed server runner (`pcbnew` shim + `dockflow` objects),
 * example gallery, action-plugin discovery from project/account
 * directory listings with toolbar-command registration, and the
 * headless `kicad-cli`-style command runner (ERC/DRC exit codes,
 * exports, upgrade, job sets) identical to the server CLI.
 */
export function ScriptingPanel({
  board,
  schematic,
  onBoard,
  accountKey,
}: {
  board: Board;
  schematic: Schematic;
  onBoard: (board: Board) => void;
  accountKey: string;
}) {
  const trpc = getPcbHost().usePcbApi();
  const storageKey = `dockflow-kicad-scripting-${accountKey}`;
  const [source, setSource] = useState<string>(() => {
    try {
      return readScopedMirror(storageKey) ?? EXAMPLE_SCRIPTS[0]?.source ?? '';
    } catch {
      return EXAMPLE_SCRIPTS[0]?.source ?? '';
    }
  });
  const [output, setOutput] = useState('');
  const [commandLine, setCommandLine] = useState('pcb drc --format json');
  const [cliOutput, setCliOutput] = useState('');
  const [pluginText, setPluginText] = useState(
    '{\n  "identifier": "com.example.nudge",\n  "name": "Nudge tools",\n  "type": "plugin",\n  "author": {"name": "Example"},\n  "licence": "MIT",\n  "versions": [{"version": "1.0.0", "kicad_version": "9.0"}],\n  "dockflow": {"commands": [{"name": "Nudge R1 right", "entry": "main.py", "className": "NudgeR1"}]}\n}',
  );
  const [pluginSource, setPluginSource] = useState(EXAMPLE_SCRIPTS[5]?.source ?? '');
  const [registered, setRegistered] = useState<Array<{ name: string; description: string }>>([]);
  const findings = useMemo(() => scanScriptSafety(source), [source]);
  const design = { board, schematic, projectName: 'dockflow' };

  const run = useMutation(
    trpc.kicad.scripting.run.mutationOptions({
      onSuccess: (result) => {
        const lines = [
          result.output.trim(),
          ...result.logs.map((log) => `[log] ${log}`),
          result.error ? `Error:\n${result.error}` : '',
          `— ${result.applied} mutation(s) applied in ${result.durationMs} ms`,
          ...result.warnings.map((warning) => `warning: ${warning}`),
          ...result.registered.map(
            (plugin) => `registered command: ${plugin.name} — ${plugin.description}`,
          ),
        ].filter(Boolean);
        setOutput(lines.join('\n'));
        if (result.registered.length) setRegistered(result.registered);
        if (result.applied > 0) onBoard({ ...result.board, preserved: board.preserved } as Board);
      },
      onError: (error) => setOutput(`Run failed: ${error.message}`),
    }),
  );
  const cli = useMutation(
    trpc.kicad.scripting.cli.mutationOptions({
      onSuccess: (result) => {
        setCliOutput(`exit ${result.exitCode}\n${result.stdout}`);
        if (result.files.length) downloadBoardFiles(result.files);
      },
      onError: (error) => setCliOutput(`CLI failed: ${error.message}`),
    }),
  );
  const discovery = useQuery(
    trpc.kicad.scripting.discoverPlugins.queryOptions({
      projectFiles: [
        { path: 'nudge/metadata.json', content: pluginText },
        { path: 'nudge/main.py', content: pluginSource },
      ],
      accountFiles: [],
    }),
  );

  const editSource = (next: string) => {
    setSource(next);
    try {
      writeScopedMirror(storageKey, next);
    } catch {
      /* storage unavailable */
    }
  };

  return (
    <div className="flex min-h-0 flex-1 gap-3 overflow-auto p-3">
      <section className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-sm font-medium">Python console</span>
          <span className="text-xs text-muted-foreground">
            sandboxed server-side · pcbnew + dockflow objects · host access required to run
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {EXAMPLE_SCRIPTS.map((example) => (
            <Button
              key={example.id}
              size="sm"
              variant="outline"
              onClick={() => editSource(example.source)}
            >
              {example.title}
            </Button>
          ))}
        </div>
        <Textarea
          aria-label="Python script"
          className="min-h-64 w-full rounded-md border bg-background p-2 font-mono text-xs"
          value={source}
          onChange={(event) => editSource(event.target.value)}
          spellCheck={false}
        />
        {findings.length > 0 && (
          <p className="text-xs text-destructive">
            Sandbox will refuse: {findings.map((f) => `line ${f.line} (${f.reason})`).join(', ')}
          </p>
        )}
        <div className="flex gap-1">
          <Button
            size="sm"
            disabled={run.isPending}
            onClick={() => run.mutate({ ...design, source })}
          >
            {run.isPending ? 'Running…' : 'Run script'}
          </Button>
          {registered.map((plugin) => (
            <Button
              key={plugin.name}
              size="sm"
              variant="secondary"
              disabled={run.isPending}
              onClick={() => run.mutate({ ...design, source, pluginCommand: plugin.name })}
            >
              ▶ {plugin.name}
            </Button>
          ))}
        </div>
        <pre
          role="log"
          aria-label="Script output"
          className="min-h-32 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap"
        >
          {output || 'Output appears here.'}
        </pre>
        <details>
          <summary className="cursor-pointer text-sm font-medium">pcbnew API surface</summary>
          <ul className="mt-1 space-y-0.5 text-xs">
            {PCBNEW_API_SURFACE.map((entry) => (
              <li key={entry.name}>
                <code>{entry.name}</code> — {entry.detail}
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="flex w-96 shrink-0 flex-col gap-3">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Headless CLI</span>
          <div className="flex gap-1">
            <Input
              aria-label="CLI command"
              className="font-mono text-xs"
              value={commandLine}
              onChange={(event) => setCommandLine(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') cli.mutate({ ...design, commandLine });
              }}
            />
            <Button
              size="sm"
              disabled={cli.isPending}
              onClick={() => cli.mutate({ ...design, commandLine })}
            >
              Run
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {CLI_COMMANDS.map((spec) => (
              <Button
                key={spec.path}
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 font-mono text-caption"
                onClick={() => setCommandLine(spec.path)}
              >
                {spec.path}
              </Button>
            ))}
          </div>
          <pre
            role="log"
            aria-label="CLI output"
            className="max-h-64 overflow-auto rounded-md border bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap"
          >
            {cliOutput || 'Exit code and output appear here; export files download.'}
          </pre>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Action plugins</span>
          <span className="text-xs text-muted-foreground">
            PCM package metadata (project scope) + Python entry; discovery validates and registers
            toolbar commands.
          </span>
          <Textarea
            aria-label="Plugin metadata.json"
            className="min-h-36 w-full rounded-md border bg-background p-2 font-mono text-xs"
            value={pluginText}
            onChange={(event) => setPluginText(event.target.value)}
            spellCheck={false}
          />
          <Textarea
            aria-label="Plugin Python source"
            className="min-h-36 w-full rounded-md border bg-background p-2 font-mono text-xs"
            value={pluginSource}
            onChange={(event) => setPluginSource(event.target.value)}
            spellCheck={false}
          />
          <div className="text-xs">
            {discovery.data?.problems.map((problem) => (
              <p key={problem} className="text-destructive">
                {problem}
              </p>
            ))}
            {discovery.data?.plugins.map((plugin) => (
              <div key={plugin.identifier} className="rounded-md border p-2">
                <p className="font-medium">
                  {plugin.name} <span className="text-muted-foreground">v{plugin.version}</span>
                </p>
                <p className="text-muted-foreground">
                  {plugin.identifier} · {plugin.scope} scope · {plugin.licence || 'no licence'}
                </p>
                {plugin.commands.map((command) => (
                  <div key={command.name} className="mt-1 flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={run.isPending}
                      onClick={() =>
                        run.mutate({
                          ...design,
                          source: plugin.sources[command.entry] ?? pluginSource,
                          pluginCommand: command.name,
                        })
                      }
                    >
                      ▶ {command.name}
                    </Button>
                    <span className="text-muted-foreground">{command.description}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

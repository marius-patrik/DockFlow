import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyScriptMutations } from '@dockflow/plugin-pcb/functions/apply-script-mutations';
import { type Board, runDrc } from '@dockflow/client/lib/kicad/board';
import { runErcFull } from '@dockflow/plugin-pcb/functions/run-erc-full';
import type { Schematic } from '@dockflow/plugin-pcb/functions/schematic';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { HARNESS, PYTHON, RESULT_MARKER, type ScriptRunResult } from './kicad-script-runner';

export async function runPythonScript(input: {
  source: string;
  board: Board;
  schematic: Schematic;
  projectName: string;
  pluginCommand?: string | undefined;
  timeoutMs?: number | undefined;
}): Promise<ScriptRunResult> {
  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-kicad-script-'));
  try {
    const harnessPath = join(dir, 'harness.py');
    await writeFile(harnessPath, HARNESS, 'utf8');
    const payload = JSON.stringify({
      source: input.source,
      board: { ...input.board, preserved: undefined },
      schematic: { ...input.schematic, preserved: undefined, embeddedSymbols: undefined },
      erc: runErcFull(input.schematic),
      drc: runDrc(input.board),
      projectName: input.projectName,
      pluginCommand: input.pluginCommand ?? null,
    });
    const raw = await new Promise<string>((resolve, reject) => {
      const child = spawn(PYTHON, ['-I', '-s', harnessPath], {
        cwd: dir,
        env: { PATH: '/usr/bin:/bin', PYTHONNOUSERSITE: '1', PYTHONDONTWRITEBYTECODE: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), input.timeoutMs ?? 10_000);
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
        if (stdout.length > 2_000_000) child.kill('SIGKILL');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-4000);
      });
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on('close', () => {
        clearTimeout(timer);
        resolve(
          stdout ||
            `${RESULT_MARKER}${JSON.stringify({ output: '', logs: [], mutations: [], registered: [], error: stderr || 'script produced no result (timeout or crash)' })}`,
        );
      });
      child.stdin.end(payload);
    });
    const line = raw.split('\n').find((entry) => entry.startsWith(RESULT_MARKER));
    const parsed = JSON.parse(
      (line ?? '').slice(RESULT_MARKER.length) ||
        '{"output":"","logs":[],"mutations":[],"registered":[],"error":"no result"}',
    ) as Omit<ScriptRunResult, 'applied' | 'warnings' | 'board' | 'durationMs'>;
    const { board, applied, warnings } = applyScriptMutations(input.board, parsed.mutations);
    return { ...parsed, board, applied, warnings, durationMs: Date.now() - started };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'line in kicad script runner',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

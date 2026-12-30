import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseNgspiceRaw,
  type SimulationResult,
  validateSpiceText,
} from '@dockflow/plugin-pcb/functions/spice';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { MAX_LOG_CHARS, MAX_RAW_BYTES, type NgspiceRun, RUN_TIMEOUT_MS } from './kicad-spice';
import { ngspiceBinary } from './ngspice-binary';

/** Run one netlist through ngspice batch mode; analysis from directive. */
export async function runNgspice(netlist: string): Promise<NgspiceRun> {
  const problems = validateSpiceText(netlist);
  if (problems.length > 0) throw new Error(problems.join('; '));
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-spice-'));
  try {
    // Strip the trailing .end; the fixed control block drives the run
    // and writes ASCII raw the engine parses.
    const body = netlist.replace(/^\.end\s*$/m, '').trimEnd();
    const deck = [
      body,
      '.control',
      'set filetype=ascii',
      'set noaskquit',
      'run',
      `write ${join(dir, 'out.raw')} all`,
      '.endc',
      '.end',
      '',
    ].join('\n');
    const deckPath = join(dir, 'circuit.cir');
    await writeFile(deckPath, deck, 'utf8');
    const { log, exitCode } = await new Promise<{ log: string; exitCode: number | null }>(
      (resolve, reject) => {
        const child = spawn(ngspiceBinary(), ['-b', deckPath], {
          stdio: ['ignore', 'pipe', 'pipe'],
          env: { PATH: process.env.PATH ?? '', HOME: dir, SPICE_LIB_DIR: join(dir, 'lib') },
        });
        let output = '';
        const timer = setTimeout(() => child.kill('SIGKILL'), RUN_TIMEOUT_MS);
        const collect = (chunk: Buffer) => {
          if (output.length < MAX_LOG_CHARS * 2) output += chunk.toString('utf8');
        };
        child.stdout.on('data', collect);
        child.stderr.on('data', collect);
        child.on('error', (error) => {
          clearTimeout(timer);
          reject(new Error(`ngspice unavailable (${ngspiceBinary()}): ${error.message}`));
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          resolve({ log: output.slice(-MAX_LOG_CHARS), exitCode: code });
        });
      },
    );
    let result: SimulationResult | null = null;
    try {
      const raw = await readFile(join(dir, 'out.raw'), 'utf8');
      if (raw.length <= MAX_RAW_BYTES) result = parseNgspiceRaw(raw);
    } catch (error) {
      ignoreCaughtError(
        'run ngspice in kicad spice',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      result = null;
    }
    return { result, log, exitCode };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

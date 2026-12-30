/**
 * KiCad SPICE simulation procedures (slice 14, parity §7): model
 * library browser, netlist generation, ngspice runs (OP/DC/AC/tran/
 * noise/TF/PZ/disto), parameter sweep + Monte Carlo, waveform CSV.
 * Spread into the kicad router as `kicad.spice.*`, auto-projected as
 * MCP tools. Execution is host-access gated (native binary), argv-only,
 * with a fixed control block — user SPICE text is validated in the
 * engine so it can never reach a shell.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  buildSpiceNetlist,
  diagnoseNgspiceLog,
  measureTrace,
  monteCarloPlan,
  operatingPointVoltages,
  parameterSweep,
  parseNgspiceRaw,
  SIMULATION_SYMBOLS,
  type SimAnalysis,
  type SimModelAssignment,
  type SimulationResult,
  searchSpiceModels,
  validateSpiceText,
  waveformCsv,
} from '@dockflow/plugin-pcb/functions/spice';
import { z } from 'zod';
import { schematicInput, toSchematic } from './kicad-schematic-input';
import { hostProcedure, protectedProcedure, t } from './procedure';
import { resolveTool } from './resolve-tool';

export const RUN_TIMEOUT_MS = 60_000;
export const MAX_RAW_BYTES = 64 * 1024 * 1024;
export const MAX_LOG_CHARS = 20_000;

export function ngspiceBinary(): string {
  const resolved = resolveTool(['ngspice', 'usr', 'bin', 'ngspice'], process.env.DOCKFLOW_NGSPICE);
  return existsSync(resolved)
    ? resolved
    : existsSync('/usr/bin/ngspice')
      ? '/usr/bin/ngspice'
      : 'ngspice';
}

export interface NgspiceRun {
  result: SimulationResult | null;
  log: string;
  exitCode: number | null;
}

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

const analysisInput: z.ZodType<SimAnalysis> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('op') }),
  z.object({
    kind: z.literal('dc'),
    source: z.string().max(64),
    start: z.number().finite(),
    stop: z.number().finite(),
    step: z.number().finite().positive(),
  }),
  z.object({
    kind: z.literal('ac'),
    sweep: z.enum(['dec', 'oct', 'lin']),
    points: z.number().int().min(1).max(1000),
    startFreq: z.number().positive(),
    stopFreq: z.number().positive(),
  }),
  z.object({
    kind: z.literal('tran'),
    step: z.number().positive(),
    stop: z.number().positive(),
    start: z.number().min(0).optional(),
    uic: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal('noise'),
    output: z.string().max(128),
    source: z.string().max(64),
    sweep: z.enum(['dec', 'oct', 'lin']),
    points: z.number().int().min(1).max(1000),
    startFreq: z.number().positive(),
    stopFreq: z.number().positive(),
  }),
  z.object({ kind: z.literal('tf'), output: z.string().max(128), source: z.string().max(64) }),
  z.object({
    kind: z.literal('pz'),
    outPos: z.string().max(128),
    outNeg: z.string().max(128),
    inPos: z.string().max(128),
    inNeg: z.string().max(128),
  }),
  z.object({
    kind: z.literal('disto'),
    sweep: z.enum(['dec', 'oct', 'lin']),
    points: z.number().int().min(1).max(1000),
    startFreq: z.number().positive(),
    stopFreq: z.number().positive(),
  }),
]);

const modelInput = z.object({
  reference: z.string().max(64),
  modelName: z.string().max(128).optional(),
  params: z.string().max(512).optional(),
  pinMap: z.array(z.number().int().min(0).max(64)).max(64).optional(),
  libraryText: z.string().max(64_000).optional(),
  value: z.string().max(256).optional(),
});

const probeInput = z.object({
  kind: z.enum(['voltage', 'current', 'differential']),
  net: z.string().max(128).optional(),
  net2: z.string().max(128).optional(),
  reference: z.string().max(64).optional(),
});

const runInput = z.object({
  schematic: schematicInput,
  analysis: analysisInput.default({ kind: 'op' }),
  models: z.array(modelInput).max(512).optional(),
  probes: z.array(probeInput).max(128).optional(),
  optionsPreset: z.enum(['default', 'convergence', 'accurate', 'fast']).default('default'),
  directives: z.array(z.string().max(512)).max(64).optional(),
  customCommand: z.string().max(4096).optional(),
  autoPower: z.boolean().default(true),
});

type RunInput = z.infer<typeof runInput>;

async function execute(input: RunInput, overrides?: Record<string, string>) {
  const models: SimModelAssignment[] = [...(input.models ?? [])];
  for (const [reference, value] of Object.entries(overrides ?? {})) {
    const existing = models.find((model) => model.reference === reference);
    if (existing) existing.value = value;
    else models.push({ reference, value });
  }
  const built = buildSpiceNetlist(toSchematic(input.schematic), {
    analysis: input.analysis,
    models,
    probes: input.probes,
    optionsPreset: input.optionsPreset,
    directives: input.directives,
    customCommand: input.customCommand,
    autoPower: input.autoPower,
  });
  const run = await runNgspice(built.netlist);
  return {
    netlist: built.netlist,
    warnings: built.warnings,
    nodes: built.nodes,
    log: run.log,
    exitCode: run.exitCode,
    diagnostics: diagnoseNgspiceLog(run.log),
    result: run.result,
    operatingPoint: run.result ? operatingPointVoltages(run.result) : {},
    measurements: Object.fromEntries(
      (run.result?.traces ?? []).map((trace) => [trace.name, measureTrace(trace.values)]),
    ),
  };
}

export const kicadSpiceRouter = t.router({
  status: protectedProcedure.query(() => {
    const binary = ngspiceBinary();
    return { available: binary !== 'ngspice' || existsSync('/usr/bin/ngspice'), binary };
  }),
  models: protectedProcedure
    .input(z.object({ query: z.string().max(256).default('') }))
    .query(({ input }) => searchSpiceModels(input.query)),
  symbols: protectedProcedure.query(() => SIMULATION_SYMBOLS),
  netlist: protectedProcedure.input(runInput).mutation(({ input }) => {
    const built = buildSpiceNetlist(toSchematic(input.schematic), {
      analysis: input.analysis,
      models: input.models,
      probes: input.probes,
      optionsPreset: input.optionsPreset,
      directives: input.directives,
      customCommand: input.customCommand,
      autoPower: input.autoPower,
    });
    return { ...built, filename: 'simulation.cir' };
  }),
  run: hostProcedure.input(runInput).mutation(({ input }) => execute(input)),
  sweep: hostProcedure
    .input(
      runInput.extend({
        sweep: z.union([
          z.object({
            kind: z.literal('parameter'),
            reference: z.string().max(64),
            values: z.array(z.string().max(64)).min(1).max(50),
          }),
          z.object({
            kind: z.literal('montecarlo'),
            tolerances: z
              .array(
                z.object({
                  reference: z.string().max(64),
                  nominal: z.string().max(64),
                  tolerancePercent: z.number().min(0).max(100),
                  distribution: z.enum(['gaussian', 'uniform']).optional(),
                }),
              )
              .min(1)
              .max(64),
            runs: z.number().int().min(1).max(100),
            seed: z.number().int().optional(),
          }),
        ]),
      }),
    )
    .mutation(async ({ input }) => {
      const plan =
        input.sweep.kind === 'parameter'
          ? parameterSweep(input.sweep.reference, input.sweep.values)
          : monteCarloPlan(input.sweep.tolerances, input.sweep.runs, input.sweep.seed ?? 42);
      const runs = [];
      for (const [index, overrides] of plan.runs.entries()) {
        const outcome = await execute(input, overrides);
        runs.push({
          label: plan.labels[index],
          overrides,
          operatingPoint: outcome.operatingPoint,
          measurements: outcome.measurements,
          diagnostics: outcome.diagnostics,
          sweepValues: outcome.result?.sweep.values ?? [],
          traces: outcome.result?.traces ?? [],
        });
      }
      return { runs };
    }),
  exportCsv: protectedProcedure
    .input(
      z.object({
        result: z.object({
          plotName: z.string().max(256),
          sweep: z.object({
            name: z.string().max(128),
            unit: z.string().max(64),
            values: z.array(z.number()).max(1_000_000),
          }),
          traces: z
            .array(
              z.object({
                name: z.string().max(128),
                unit: z.string().max(64),
                values: z.array(z.number()).max(1_000_000),
              }),
            )
            .max(256),
        }),
      }),
    )
    .mutation(({ input }) => ({ filename: 'waveform.csv', content: waveformCsv(input.result) })),
});

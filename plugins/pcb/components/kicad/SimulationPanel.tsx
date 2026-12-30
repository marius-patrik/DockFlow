import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adoptUnscopedSimulationSetups } from '@/lib/kicad/adopt-unscoped-simulation-setups';
import { downloadBoardFiles } from '@/lib/kicad/download-board-files';
import { compileNets, type Schematic } from '@/lib/kicad/schematic';
import { downloadBoardFiles } from '@dockflow/plugin-pcb/functions/download-board-files';
import { compileNets, type Schematic } from '@dockflow/plugin-pcb/functions/schematic';
import { readScopedMirror } from '@dockflow/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@dockflow/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { downloadBoardFiles } from '../../functions/download-board-files';
import { compileNets, type Schematic } from '../../functions/schematic';
import {
  parseSimulationSetupsByProject,
  type SimulationSetupsByProject,
} from '@/lib/kicad/simulation-setups-by-project';
import {
  acMagnitudePhase,
  BUILTIN_SPICE_MODELS,
  cursorValue,
  fftSpectrum,
  formatSpiceValue,
  measureTrace,
  type OptionsPreset,
  parseSetup,
  parseSpiceValue,
  type SimAnalysis,
  type SimModelAssignment,
  type SimulationResult,
  type SimulationSetup,
  serializeSetup,
  waveformCsv,
} from '@/lib/kicad/spice';
import { withSimulationSetupsForProject } from '@/lib/kicad/with-simulation-setups-for-project';
import { readSyncedSetting } from '@/lib/profile-sync/read-synced-setting';
import { KICAD_SIMULATION_SETUPS_KEY } from '@/lib/profile-sync/synced-setting-keys';
import { writeSyncedSetting } from '@/lib/profile-sync/write-synced-setting';
} from '@dockflow/plugin-pcb/functions/spice';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { useTRPC } from '@/lib/trpc';
} from '../../functions/spice';
import { getPcbHost } from '../pcb-host/get-pcb-host';

type AnalysisKind = SimAnalysis['kind'];
type RunOutcome = {
  netlist: string;
  warnings: string[];
  log: string;
  diagnostics: Array<{ problem: string; suggestion: string }>;
  result: SimulationResult | null;
  operatingPoint: Record<string, number>;
};

const TRACE_COLOURS = ['#e5c07b', '#61afef', '#98c379', '#e06c75', '#c678dd', '#56b6c2'];

function Waveform({
  result,
  mode,
  cursors,
  onCursor,
}: {
  result: SimulationResult;
  mode: 'linear' | 'magnitude' | 'phase' | 'fft';
  cursors: [number | null, number | null];
  onCursor: (at: number, second: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const series = useMemo(() => {
    if (mode === 'fft') {
      const trace = result.traces[0];
      if (!trace) return { x: [] as number[], lines: [] as Array<{ name: string; y: number[] }> };
      const spectrum = fftSpectrum(result.sweep.values, trace.values);
      return {
        x: spectrum.map((bin) => bin.frequency),
        lines: [{ name: `${trace.name} FFT dB`, y: spectrum.map((bin) => bin.magnitudeDb) }],
      };
    }
    if (mode === 'magnitude' || mode === 'phase') {
      return {
        x: result.sweep.values,
        lines: result.traces.map((trace) => {
          const { magnitudeDb, phaseDeg } = acMagnitudePhase(trace);
          return { name: trace.name, y: mode === 'magnitude' ? magnitudeDb : phaseDeg };
        }),
      };
    }
    return {
      x: result.sweep.values,
      lines: result.traces.map((trace) => ({ name: trace.name, y: trace.values })),
    };
  }, [result, mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || series.x.length === 0) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    const logX = mode !== 'linear' && series.x.every((value) => value > 0);
    const xOf = (value: number) => (logX ? Math.log10(value) : value);
    const xs = series.x.map(xOf);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    const allY = series.lines.flatMap((line) => line.y).filter(Number.isFinite);
    if (allY.length === 0) return;
    let yMin = Math.min(...allY);
    let yMax = Math.max(...allY);
    if (yMin === yMax) {
      yMin -= 1;
      yMax += 1;
    }
    const pad = (yMax - yMin) * 0.08;
    yMin -= pad;
    yMax += pad;
    const px = (value: number) => 44 + ((xOf(value) - xMin) / (xMax - xMin || 1)) * (width - 56);
    const py = (value: number) => height - 24 - ((value - yMin) / (yMax - yMin)) * (height - 36);
    context.strokeStyle = 'rgba(128,128,128,0.35)';
    context.fillStyle = 'rgba(160,160,160,0.9)';
    context.font = '10px sans-serif';
    for (let i = 0; i <= 4; i++) {
      const y = yMin + ((yMax - yMin) * i) / 4;
      context.beginPath();
      context.moveTo(44, py(y));
      context.lineTo(width - 12, py(y));
      context.stroke();
      context.fillText(formatSpiceValue(y), 2, py(y) + 3);
      const xValue = logX ? 10 ** (xMin + ((xMax - xMin) * i) / 4) : xMin + ((xMax - xMin) * i) / 4;
      context.fillText(formatSpiceValue(xValue), px(xValue) - 10, height - 8);
    }
    series.lines.forEach((line, lineIndex) => {
      context.strokeStyle = TRACE_COLOURS[lineIndex % TRACE_COLOURS.length] as string;
      context.lineWidth = 1.6;
      context.beginPath();
      line.y.forEach((y, index) => {
        const x = series.x[index] as number;
        if (index === 0) context.moveTo(px(x), py(y));
        else context.lineTo(px(x), py(y));
      });
      context.stroke();
      context.fillStyle = TRACE_COLOURS[lineIndex % TRACE_COLOURS.length] as string;
      context.fillText(line.name, 50 + lineIndex * 110, 14);
    });
    cursors.forEach((cursor, index) => {
      if (cursor === null) return;
      context.strokeStyle = index === 0 ? '#ffffff' : '#ff9e64';
      context.setLineDash([4, 4]);
      context.beginPath();
      context.moveTo(px(cursor), 18);
      context.lineTo(px(cursor), height - 24);
      context.stroke();
      context.setLineDash([]);
    });
  }, [series, cursors, mode]);

  return (
    <canvas
      ref={canvasRef}
      width={860}
      height={320}
      className="w-full rounded border bg-black/30"
      aria-label="Simulation waveform"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const fraction = ((event.clientX - rect.left) / rect.width) * 860;
        const plotFraction = (fraction - 44) / (860 - 56);
        const xs = series.x;
        if (xs.length === 0) return;
        const logX = mode !== 'linear' && xs.every((value) => value > 0);
        const min = logX ? Math.log10(xs[0] as number) : (xs[0] as number);
        const max = logX ? Math.log10(xs[xs.length - 1] as number) : (xs[xs.length - 1] as number);
        const at = min + plotFraction * (max - min);
        onCursor(logX ? 10 ** at : at, event.shiftKey);
      }}
    />
  );
}

export function SimulationPanel({
  schematic,
  accountKey,
  projectKey,
}: {
  schematic: Schematic;
  accountKey: string;
  /** Root schematic uuid: the project identity setups scope to. */
  projectKey: string;
}) {
  const trpc = getPcbHost().usePcbApi();
  const runMutation = useMutation(trpc.kicad.spice.run.mutationOptions());
  const sweepMutation = useMutation(trpc.kicad.spice.sweep.mutationOptions());
  const nets = useMemo(
    () => compileNets(schematic).filter((net) => net.pins.length > 0),
    [schematic],
  );
  const components = schematic.symbols.filter((symbol) => !symbol.reference.startsWith('#'));
  const sources = components.filter((symbol) => /^[VI]/i.test(symbol.reference));

  const [kind, setKind] = useState<AnalysisKind>('op');
  const [source, setSource] = useState('V1');
  const [start, setStart] = useState('0');
  const [stop, setStop] = useState('5');
  const [step, setStep] = useState('0.1');
  const [points, setPoints] = useState('20');
  const [output, setOutput] = useState('OUT');
  const [preset, setPreset] = useState<OptionsPreset>('default');
  const [customCommand, setCustomCommand] = useState('');
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'linear' | 'magnitude' | 'phase' | 'fft'>('linear');
  const [cursors, setCursors] = useState<[number | null, number | null]>([null, null]);
  const [probeNets, setProbeNets] = useState<string[]>([]);
  const [models, setModels] = useState<Record<string, SimModelAssignment>>({});
  const [selectedRef, setSelectedRef] = useState('');
  const [modelQuery, setModelQuery] = useState('');
  const [sweepRef, setSweepRef] = useState('R1');
  const [sweepValues, setSweepValues] = useState('1k, 10k, 100k');
  const [mcTolerance, setMcTolerance] = useState('5');
  const [mcRuns, setMcRuns] = useState('20');
  const [sweepSummary, setSweepSummary] = useState<string[]>([]);
  const [setupName, setSetupName] = useState('Setup 1');
  const setupKey = `dockflow-kicad-sim-setups-${accountKey}`;
  // Setups scope per project (root schematic uuid) inside the
  // per-account synced record; pre-scoping account-global setups
  // are adopted by the first project opened.
  const [setupsByProject, setSetupsByProject] = useState<SimulationSetupsByProject>(() =>
    adoptUnscopedSimulationSetups(
      readSyncedSetting(KICAD_SIMULATION_SETUPS_KEY, setupKey, parseSimulationSetupsByProject) ??
        {},
      projectKey,
    ),
  );
  const setups = setupsByProject[projectKey] ?? [];
  // Mount/change write migrates pre-sync mirror setups (and the
  // unscoped adoption) into the account settings record; equal
  // values no-op in the writer.
  useEffect(() => {
    writeSyncedSetting(KICAD_SIMULATION_SETUPS_KEY, setupKey, setupsByProject);
  }, [setupsByProject, setupKey]);

  const analysis = (): SimAnalysis => {
    const value = (text: string, fallback: number) => parseSpiceValue(text) ?? fallback;
    switch (kind) {
      case 'dc':
        return {
          kind,
          source,
          start: value(start, 0),
          stop: value(stop, 5),
          step: value(step, 0.1),
        };
      case 'ac':
      case 'disto':
        return {
          kind,
          sweep: 'dec',
          points: Number(points) || 20,
          startFreq: value(start, 10),
          stopFreq: value(stop, 100_000),
        };
      case 'tran':
        return { kind, step: value(step, 1e-6), stop: value(stop, 0.01) };
      case 'noise':
        return {
          kind,
          output,
          source,
          sweep: 'dec',
          points: Number(points) || 10,
          startFreq: value(start, 10),
          stopFreq: value(stop, 100_000),
        };
      case 'tf':
        return { kind, output, source };
      case 'pz':
        return { kind, outPos: output, outNeg: '0', inPos: nets[0]?.name ?? 'IN', inNeg: '0' };
      default:
        return { kind: 'op' };
    }
  };

  const payload = () => ({
    schematic: {
      uuid: schematic.uuid,
      paper: schematic.paper,
      symbols: schematic.symbols,
      wires: schematic.wires,
      labels: schematic.labels,
      junctions: schematic.junctions,
      noConnects: schematic.noConnects,
      busEntries: schematic.busEntries,
      busAliases: schematic.busAliases,
      netColors: schematic.netColors,
    },
    analysis: analysis(),
    models: Object.values(models),
    probes: probeNets.map((net) => ({ kind: 'voltage' as const, net })),
    optionsPreset: preset,
    customCommand: customCommand || undefined,
    autoPower: true,
  });

  const run = async () => {
    setError('');
    try {
      const result = await runMutation.mutateAsync(payload());
      setOutcome(result as RunOutcome);
      setMode(kind === 'ac' || kind === 'noise' || kind === 'disto' ? 'magnitude' : 'linear');
      setCursors([null, null]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const runSweep = async (monteCarlo: boolean) => {
    setError('');
    try {
      const result = await sweepMutation.mutateAsync({
        ...payload(),
        sweep: monteCarlo
          ? {
              kind: 'montecarlo' as const,
              tolerances: components
                .filter((symbol) => /^[RCL]/i.test(symbol.reference))
                .map((symbol) => ({
                  reference: symbol.reference,
                  nominal: models[symbol.reference]?.value ?? symbol.value,
                  tolerancePercent: Number(mcTolerance) || 5,
                })),
              runs: Number(mcRuns) || 20,
            }
          : {
              kind: 'parameter' as const,
              reference: sweepRef,
              values: sweepValues
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean),
            },
      });
      setSweepSummary(
        result.runs.map((entry) => {
          const trace = entry.traces[0];
          const measured = trace ? measureTrace(trace.values) : null;
          const op = Object.entries(entry.operatingPoint)
            .map(([node, volts]) => `${node}=${volts.toFixed(3)}V`)
            .join(' ');
          return `${entry.label}: ${measured ? `${trace?.name} avg ${formatSpiceValue(measured.average)} pp ${formatSpiceValue(measured.peakToPeak)}` : op}`;
        }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  const saveSetup = () => {
    const setup: SimulationSetup = {
      name: setupName,
      analysis: analysis(),
      models: Object.values(models),
      probes: probeNets.map((net) => ({ kind: 'voltage', net })),
      optionsPreset: preset,
      directives: customCommand ? customCommand.split('\n') : [],
    };
    setSetupsByProject((current) =>
      withSimulationSetupsForProject(current, projectKey, [
        ...(current[projectKey] ?? []).filter((entry) => entry.name !== setup.name),
        setup,
      ]),
    );
  };

  const restoreSetup = (setup: SimulationSetup) => {
    const parsed = parseSetup(serializeSetup(setup));
    setKind(parsed.analysis.kind);
    setPreset(parsed.optionsPreset);
    setModels(Object.fromEntries(parsed.models.map((model) => [model.reference, model])));
    setProbeNets(parsed.probes.map((probe) => probe.net ?? '').filter(Boolean));
    setCustomCommand(parsed.directives.join('\n'));
  };

  const result = outcome?.result;
  const cursorReadout = cursors.map((cursor) =>
    cursor === null || !result
      ? null
      : result.traces.map(
          (trace) =>
            `${trace.name}=${formatSpiceValue(cursorValue(result.sweep.values, trace.values, cursor))}`,
        ),
  );

  return (
    <div className="flex min-h-0 flex-1 gap-2 overflow-auto p-2 text-sm">
      <div className="flex w-72 shrink-0 flex-col gap-2">
        <label className="flex flex-col gap-1">
          Analysis
          <select
            className="rounded border bg-background p-1"
            value={kind}
            onChange={(event) => setKind(event.target.value as AnalysisKind)}
          >
            {['op', 'dc', 'ac', 'tran', 'noise', 'tf', 'pz', 'disto'].map((entry) => (
              <option key={entry} value={entry}>
                {entry.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-1">
          <div className="flex flex-col gap-1">
            Source
            <Input aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            Output net
            <Input
              aria-label="Output net"
              value={output}
              onChange={(e) => setOutput(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            Start
            <Input aria-label="Start" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            Stop
            <Input aria-label="Stop" value={stop} onChange={(e) => setStop(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            Step
            <Input aria-label="Step" value={step} onChange={(e) => setStep(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            Points/dec
            <Input
              aria-label="Points/dec"
              value={points}
              onChange={(e) => setPoints(e.target.value)}
            />
          </div>
        </div>
        <label className="flex flex-col gap-1">
          ngspice options preset
          <select
            className="rounded border bg-background p-1"
            value={preset}
            onChange={(event) => setPreset(event.target.value as OptionsPreset)}
          >
            {['default', 'convergence', 'accurate', 'fast'].map((entry) => (
              <option key={entry}>{entry}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Custom command / directives
          <textarea
            className="min-h-16 rounded border bg-background p-1 font-mono text-xs"
            placeholder={'.ic v(OUT)=0\n.temp 85'}
            aria-label="Custom simulation commands"
            value={customCommand}
            onChange={(event) => setCustomCommand(event.target.value)}
          />
        </label>
        <div>
          <p className="font-medium">Probes</p>
          <div className="flex flex-wrap gap-1">
            {nets.map((net) => (
              <Button
                key={net.name}
                size="sm"
                variant={probeNets.includes(net.name) ? 'default' : 'ghost'}
                onClick={() =>
                  setProbeNets((current) =>
                    current.includes(net.name)
                      ? current.filter((entry) => entry !== net.name)
                      : [...current, net.name],
                  )
                }
              >
                v({net.name})
              </Button>
            ))}
            {sources.map((symbol) => (
              <span key={symbol.uuid} className="px-1 text-xs text-muted-foreground">
                i({symbol.reference.toLowerCase()}) in traces
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className="font-medium">Tuner (live values)</p>
          {components
            .filter((symbol) => /^[RCLVI]/i.test(symbol.reference))
            .map((symbol) => {
              const current = models[symbol.reference]?.value ?? symbol.value;
              const numeric = parseSpiceValue(current);
              return (
                <label key={symbol.uuid} className="flex items-center gap-1 text-xs">
                  <span className="w-10">{symbol.reference}</span>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={0.01}
                    value={numeric && numeric > 0 ? Math.log10(numeric) : 0}
                    onChange={(event) => {
                      const value = formatSpiceValue(10 ** Number(event.target.value));
                      setModels((currentModels) => ({
                        ...currentModels,
                        [symbol.reference]: {
                          ...currentModels[symbol.reference],
                          reference: symbol.reference,
                          value,
                        },
                      }));
                    }}
                  />
                  <span className="w-16">{current}</span>
                </label>
              );
            })}
        </div>
        <div>
          <p className="font-medium">Model editor</p>
          <select
            aria-label="Model editor"
            className="w-full rounded border bg-background p-1"
            value={selectedRef}
            onChange={(event) => setSelectedRef(event.target.value)}
          >
            <option value="">Select component…</option>
            {components.map((symbol) => (
              <option key={symbol.uuid} value={symbol.reference}>
                {symbol.reference} ({symbol.libId})
              </option>
            ))}
          </select>
          {selectedRef && (
            <div className="mt-1 flex flex-col gap-1">
              <select
                aria-label="Model"
                className="rounded border bg-background p-1"
                value={models[selectedRef]?.modelName ?? ''}
                onChange={(event) =>
                  setModels((current) => ({
                    ...current,
                    [selectedRef]: {
                      ...current[selectedRef],
                      reference: selectedRef,
                      modelName: event.target.value || undefined,
                    },
                  }))
                }
              >
                <option value="">Automatic model</option>
                {BUILTIN_SPICE_MODELS.map((model) => (
                  <option key={model.name} value={model.name}>
                    {model.name} — {model.description}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Parameters (e.g. AREA=2)"
                value={models[selectedRef]?.params ?? ''}
                onChange={(event) =>
                  setModels((current) => ({
                    ...current,
                    [selectedRef]: {
                      ...current[selectedRef],
                      reference: selectedRef,
                      params: event.target.value,
                    },
                  }))
                }
              />
              <Input
                placeholder="Pin map indices (e.g. 2,0,1)"
                value={models[selectedRef]?.pinMap?.join(',') ?? ''}
                onChange={(event) =>
                  setModels((current) => ({
                    ...current,
                    [selectedRef]: {
                      ...current[selectedRef],
                      reference: selectedRef,
                      pinMap: event.target.value.split(',').map(Number).filter(Number.isFinite),
                    },
                  }))
                }
              />
              <textarea
                className="min-h-20 rounded border bg-background p-1 font-mono text-xs"
                placeholder={'.model MYD D(IS=1e-14)\n.subckt … .ends'}
                aria-label="Device models"
                value={models[selectedRef]?.libraryText ?? ''}
                onChange={(event) =>
                  setModels((current) => ({
                    ...current,
                    [selectedRef]: {
                      ...current[selectedRef],
                      reference: selectedRef,
                      libraryText: event.target.value,
                    },
                  }))
                }
              />
            </div>
          )}
        </div>
        <div>
          <p className="font-medium">Model library</p>
          <Input
            placeholder="Search models…"
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
          />
          {BUILTIN_SPICE_MODELS.filter((model) =>
            `${model.name} ${model.description}`.toLowerCase().includes(modelQuery.toLowerCase()),
          ).map((model) => (
            <p key={model.name} className="text-xs">
              {model.name} — {model.description}{' '}
              <a className="underline" href={model.datasheet} target="_blank" rel="noreferrer">
                datasheet
              </a>
            </p>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap gap-1">
          <Button size="sm" onClick={run} disabled={runMutation.isPending}>
            {runMutation.isPending ? 'Running…' : 'Run simulation'}
          </Button>
          {(['linear', 'magnitude', 'phase', 'fft'] as const).map((entry) => (
            <Button
              key={entry}
              size="sm"
              variant={mode === entry ? 'default' : 'ghost'}
              onClick={() => setMode(entry)}
            >
              {entry === 'magnitude' ? 'Magnitude dB' : entry === 'fft' ? 'FFT' : entry}
            </Button>
          ))}
          <Button
            size="sm"
            variant="ghost"
            disabled={!outcome}
            onClick={() =>
              outcome &&
              downloadBoardFiles([{ filename: 'simulation.cir', content: outcome.netlist }])
            }
          >
            Export netlist
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={!result}
            onClick={() =>
              result &&
              downloadBoardFiles([{ filename: 'waveform.csv', content: waveformCsv(result) }])
            }
          >
            Export CSV
          </Button>
        </div>
        {error && <p className="text-destructive">{error}</p>}
        {components.length === 0 && (
          <p className="text-muted-foreground">
            Place components (V, R, C, D, Q, U…) and a GND power symbol in the Schematic tab, label
            nets, then run.
          </p>
        )}
        {result && result.sweep.values.length > 1 && (
          <Waveform
            result={result}
            mode={mode}
            cursors={cursors}
            onCursor={(at, second) =>
              setCursors((current) => (second ? [current[0], at] : [at, current[1]]))
            }
          />
        )}
        {cursorReadout.some(Boolean) && (
          <p className="text-xs">
            Click = cursor A, Shift+click = cursor B.{' '}
            {cursorReadout.map((entry, index) =>
              entry
                ? `${index === 0 ? 'A' : 'B'} @ ${formatSpiceValue(cursors[index] ?? 0)}: ${entry.join(' ')} `
                : '',
            )}
            {cursors[0] !== null &&
              cursors[1] !== null &&
              `Δ=${formatSpiceValue(Math.abs(cursors[1] - cursors[0]))}`}
          </p>
        )}
        {outcome && Object.keys(outcome.operatingPoint).length > 0 && (
          <div>
            <p className="font-medium">Node voltages (operating point annotation)</p>
            <p className="text-xs">
              {Object.entries(outcome.operatingPoint)
                .map(([node, volts]) => `${node} = ${volts.toFixed(4)} V`)
                .join(' · ')}
            </p>
          </div>
        )}
        {result && result.traces.length > 0 && (
          <table className="text-xs">
            <thead>
              <tr>
                <th className="text-start">Trace</th>
                <th>Min</th>
                <th>Max</th>
                <th>Pk-pk</th>
                <th>Average</th>
                <th>RMS</th>
              </tr>
            </thead>
            <tbody>
              {result.traces.map((trace) => {
                const measured = measureTrace(trace.values);
                return (
                  <tr key={trace.name}>
                    <td>{trace.name}</td>
                    <td>{formatSpiceValue(measured.min)}</td>
                    <td>{formatSpiceValue(measured.max)}</td>
                    <td>{formatSpiceValue(measured.peakToPeak)}</td>
                    <td>{formatSpiceValue(measured.average)}</td>
                    <td>{formatSpiceValue(measured.rms)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <div className="flex flex-wrap items-end gap-1">
          <div className="flex flex-col gap-1 text-xs">
            Sweep ref
            <Input
              aria-label="Sweep ref"
              value={sweepRef}
              onChange={(e) => setSweepRef(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1 text-xs">
            Values
            <Input
              aria-label="Values"
              value={sweepValues}
              onChange={(e) => setSweepValues(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => runSweep(false)}
            disabled={sweepMutation.isPending}
          >
            Parameter sweep
          </Button>
          <div className="flex flex-col gap-1 text-xs">
            MC tol %
            <Input
              aria-label="MC tol %"
              value={mcTolerance}
              onChange={(e) => setMcTolerance(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1 text-xs">
            MC runs
            <Input
              aria-label="MC runs"
              value={mcRuns}
              onChange={(e) => setMcRuns(e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => runSweep(true)}
            disabled={sweepMutation.isPending}
          >
            Monte Carlo
          </Button>
        </div>
        {sweepSummary.length > 0 && (
          <pre className="max-h-40 overflow-auto rounded border p-1 text-xs">
            {sweepSummary.join('\n')}
          </pre>
        )}
        <div className="flex flex-wrap items-end gap-1">
          <div className="flex flex-col gap-1 text-xs">
            Setup name
            <Input
              aria-label="Setup name"
              value={setupName}
              onChange={(e) => setSetupName(e.target.value)}
            />
          </div>
          <Button size="sm" variant="ghost" onClick={saveSetup}>
            Save setup
          </Button>
          {setups.map((setup) => (
            <Button key={setup.name} size="sm" variant="ghost" onClick={() => restoreSetup(setup)}>
              {setup.name}
            </Button>
          ))}
        </div>
        {outcome?.warnings.map((warning) => (
          <p key={warning} className="text-xs text-[var(--warning)]">
            {warning}
          </p>
        ))}
        {outcome?.diagnostics.map((diagnostic) => (
          <p key={diagnostic.problem} className="text-xs text-destructive">
            {diagnostic.problem} — {diagnostic.suggestion}
          </p>
        ))}
        {outcome && (
          <details>
            <summary className="cursor-pointer text-xs">Netlist + ngspice log</summary>
            <pre className="max-h-64 overflow-auto rounded border p-1 text-xs">
              {outcome.netlist}
            </pre>
            <pre className="max-h-64 overflow-auto rounded border p-1 text-xs">{outcome.log}</pre>
          </details>
        )}
      </div>
    </div>
  );
}

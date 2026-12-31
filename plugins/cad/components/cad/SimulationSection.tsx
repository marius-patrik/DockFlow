import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation } from '@tanstack/react-query';
import { Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  CadDesign,
  CadSimulationResult,
  CadSimulationStudy,
  CadSimulationStudyType,
} from '../../functions/cad-types';
import { SIMULATION_STUDY_TYPES } from '../../functions/simulation';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Simulation sidebar section (Fusion parity §11): studies on the
 * design, face-selector constraints/loads, server solve with contour
 * legend (min/max), safety factor, reactions, modal/buckling/fatigue
 * readouts, mesh convergence and PDF report. The same studies solve
 * for agents via `cad.simulationSolve` MCP.
 */

let counter = 0;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${counter++}`;
const selectClass = 'h-7 w-full rounded-md border border-border bg-background px-1 text-xs';
const FACES = [
  { label: 'Min X', axis: 0, side: 'min' as const },
  { label: 'Max X', axis: 0, side: 'max' as const },
  { label: 'Min Y', axis: 1, side: 'min' as const },
  { label: 'Max Y', axis: 1, side: 'max' as const },
  { label: 'Min Z', axis: 2, side: 'min' as const },
  { label: 'Max Z', axis: 2, side: 'max' as const },
];

function defaultStudy(type: CadSimulationStudyType): CadSimulationStudy {
  const thermal = type.startsWith('thermal');
  return {
    id: uid('study'),
    name: `${type} study`,
    type,
    divisions: 8,
    constraints: [
      { id: uid('c'), kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } },
    ],
    loads: thermal
      ? [
          {
            id: uid('l'),
            kind: 'temperature',
            selector: { kind: 'face', axis: 0, side: 'max' },
            magnitude: 120,
          },
        ]
      : [
          {
            id: uid('l'),
            kind: 'force',
            selector: { kind: 'face', axis: 0, side: 'max' },
            vector: [0, 0, -100],
          },
        ],
    ambientC: 20,
    cycles: 1_000_000,
    massTargetFraction: 0.7,
    deformedScale: 1,
  };
}

export function SimulationSection({
  design,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const solve = useMutation(trpc.cad.simulationSolve.mutationOptions());
  const convergence = useMutation(trpc.cad.simulationConvergence.mutationOptions());
  const report = useMutation(trpc.cad.simulationReport.mutationOptions());
  const studies = design.simulationStudies ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<CadSimulationResult | null>(null);
  const [rows, setRows] = useState<Array<Record<string, unknown>> | null>(null);
  const study = studies.find((entry) => entry.id === selectedId) ?? studies[0] ?? null;

  const update = (next: CadSimulationStudy) =>
    onChange({
      ...design,
      simulationStudies: studies.map((entry) => (entry.id === next.id ? next : entry)),
    });

  const run = async () => {
    if (!study) return;
    onNotice(null);
    try {
      setResult(
        (await solve.mutateAsync({ document: design, studyId: study.id })) as CadSimulationResult,
      );
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'simulation failed');
    }
  };

  const faceSelect = (
    value: { axis?: number | undefined; side?: string | undefined },
    onPick: (axis: number, side: 'min' | 'max') => void,
    label: string,
  ) => (
    <div className="block text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
        aria-label="Axis and side"
        className={selectClass}
        value={`${value.axis ?? 0}-${value.side ?? 'min'}`}
        onValueChange={(event) => {
          const [axis, side] = event.split('-');
          onPick(Number(axis), side as 'min' | 'max');
        }}
      >
        {FACES.map((face) => (
          <option key={face.label} value={`${face.axis}-${face.side}`}>
            {face.label}
          </option>
        ))}
      </ChoiceSelect>
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-muted-foreground">Simulation</div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const next = defaultStudy('static');
            onChange({ ...design, simulationStudies: [...studies, next] });
            setSelectedId(next.id);
          }}
        >
          <Plus className="size-3" /> Study
        </Button>
      </div>
      {studies.length > 0 && (
        <ChoiceSelect
          className={selectClass}
          value={study?.id ?? ''}
          onValueChange={(event) => setSelectedId(event)}
          aria-label="Simulation study"
        >
          {studies.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name} ({entry.type})
            </option>
          ))}
        </ChoiceSelect>
      )}
      {study && (
        <>
          <label className="block text-xs text-muted-foreground">
            Type
            <ChoiceSelect
              className={selectClass}
              value={study.type}
              onValueChange={(event) =>
                update({
                  ...defaultStudy(event as CadSimulationStudyType),
                  id: study.id,
                  name: study.name,
                })
              }
            >
              {SIMULATION_STUDY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </ChoiceSelect>
          </label>
          <label className="block text-xs text-muted-foreground">
            Mesh divisions (longest axis): {study.divisions ?? 8}
            <input
              type="range"
              min={2}
              max={14}
              value={study.divisions ?? 8}
              className="w-full"
              onChange={(event) => update({ ...study, divisions: Number(event.target.value) })}
            />
          </label>
          {faceSelect(
            study.constraints?.[0]?.selector ?? {},
            (axis, side) =>
              update({
                ...study,
                constraints: [
                  {
                    id: study.constraints?.[0]?.id ?? uid('c'),
                    kind: 'fixed',
                    selector: { kind: 'face', axis, side },
                  },
                ],
              }),
            'Fixed face',
          )}
          {faceSelect(
            study.loads?.[0]?.selector ?? {},
            (axis, side) => {
              const load = study.loads?.[0];
              if (load)
                update({ ...study, loads: [{ ...load, selector: { kind: 'face', axis, side } }] });
            },
            'Load face',
          )}
          {study.type.startsWith('thermal') ? (
            <div className="block text-xs text-muted-foreground">
              Temperature °C
              <NumericInput
                id="cad-simulation-temperature"
                aria-label="Temperature °C"
                step={0.01}
                value={study.loads?.[0]?.magnitude ?? 120}
                onChange={(magnitude) => {
                  const load = study.loads?.[0];
                  if (load) update({ ...study, loads: [{ ...load, magnitude }] });
                }}
              />
            </div>
          ) : (
            <div className="block text-xs text-muted-foreground">
              Force Z (N)
              <NumericInput
                id="cad-simulation-force-z"
                aria-label="Force Z (N)"
                step={0.01}
                value={study.loads?.[0]?.vector?.[2] ?? -100}
                onChange={(forceZ) => {
                  const load = study.loads?.[0];
                  if (load) update({ ...study, loads: [{ ...load, vector: [0, 0, forceZ] }] });
                }}
              />
            </div>
          )}
          <div className="block text-xs text-muted-foreground">
            Deformed scale
            <NumericInput
              id="cad-simulation-deformed-scale"
              aria-label="Deformed scale"
              step={0.01}
              value={study.deformedScale ?? 1}
              onChange={(deformedScale) => update({ ...study, deformedScale })}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" onClick={() => void run()} disabled={solve.isPending}>
              <Play className="size-3" /> {solve.isPending ? 'Solving…' : 'Solve'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={convergence.isPending}
              onClick={async () => {
                try {
                  setRows(
                    (await convergence.mutateAsync({
                      document: design,
                      studyId: study.id,
                      divisions: [4, 7, 10],
                    })) as Array<Record<string, unknown>>,
                  );
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'convergence failed');
                }
              }}
            >
              Convergence
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={report.isPending}
              onClick={async () => {
                try {
                  const { pdfBase64 } = await report.mutateAsync({
                    document: design,
                    studyId: study.id,
                  });
                  const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
                  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
                  const anchor = document.createElement('a');
                  anchor.href = url;
                  anchor.download = `${study.name}.pdf`;
                  anchor.click();
                  URL.revokeObjectURL(url);
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'report failed');
                }
              }}
            >
              PDF report
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onChange({
                  ...design,
                  simulationStudies: studies.filter((entry) => entry.id !== study.id),
                })
              }
            >
              <Trash2 className="size-3" />
            </Button>
          </div>
        </>
      )}
      {result && (
        <div className="space-y-1 text-xs text-muted-foreground">
          <div>
            Mesh: {result.mesh.elements} elements · {result.mesh.nodes} nodes · aspect{' '}
            {result.mesh.maxAspectRatio.toFixed(1)}
          </div>
          {result.maxVonMisesMpa !== undefined && (
            <>
              <div
                className="h-2 rounded"
                style={{
                  background: 'linear-gradient(to right, #2563eb, #22c55e, #eab308, #ef4444)',
                }}
                role="img"
                aria-label="von Mises contour legend"
              />
              <div>
                von Mises 0 → {result.maxVonMisesMpa.toFixed(1)} MPa · safety factor min{' '}
                {result.minSafetyFactor?.toFixed(2)}
              </div>
              <div>
                Max displacement {result.maxDisplacementMm?.toFixed(4)} mm · reactions{' '}
                {result.reactionsN?.map((v) => v.toFixed(1)).join(', ')} N
              </div>
            </>
          )}
          {result.maxTemperatureC !== undefined && (
            <div>
              Temperature {result.minTemperatureC?.toFixed(1)} → {result.maxTemperatureC.toFixed(1)}{' '}
              °C
            </div>
          )}
          {result.modalFrequenciesHz && (
            <div>
              Modes: {result.modalFrequenciesHz.map((v) => `${v.toFixed(1)} Hz`).join(' · ')}
            </div>
          )}
          {result.bucklingLoadFactor !== undefined && (
            <div>Buckling load factor: {result.bucklingLoadFactor?.toFixed(3) ?? 'n/a'}</div>
          )}
          {result.fatigue && (
            <div>
              Fatigue life:{' '}
              {result.fatigue.lifeCycles === null
                ? 'infinite (below endurance limit)'
                : `${result.fatigue.lifeCycles.toExponential(2)} cycles`}
            </div>
          )}
          {result.optimisation && (
            <div>
              Shape optimisation mass saving {result.optimisation.massSavingPercent.toFixed(1)}%
            </div>
          )}
          {result.warnings.map((warning) => (
            <div key={warning}>⚠ {warning}</div>
          ))}
        </div>
      )}
      {rows && (
        <div className="space-y-0.5 text-xs text-muted-foreground">
          {rows.map((row) => (
            <div key={String(row.divisions)}>
              div {String(row.divisions)}: {String(row.elements)} el · VM{' '}
              {typeof row.maxVonMisesMpa === 'number' ? row.maxVonMisesMpa.toFixed(1) : '–'} MPa ·
              disp{' '}
              {typeof row.maxDisplacementMm === 'number' ? row.maxDisplacementMm.toFixed(4) : '–'}{' '}
              mm
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

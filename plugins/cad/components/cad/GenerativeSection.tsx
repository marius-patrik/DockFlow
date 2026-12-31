import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput, OptionalNumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { HonestProgress } from '@dockflow/lib/components/ui/progress';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Play, Plus, Square, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type {
  CadDesign,
  CadGenerativeMethod,
  CadGenerativeOutcome,
  CadGenerativeStudy,
} from '../../functions/cad-types';
import { GENERATIVE_METHODS } from '../../functions/generative';
import { PHYSICAL_MATERIAL_LIBRARY } from '../../functions/materials';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Generative design sidebar section (Fusion parity §12): study setup
 * (preserve/obstacle geometry, load case shared with the simulation
 * setup, manufacturing constraints, material candidates with cost,
 * objective + safety target), server solve job with progress/cancel,
 * outcome exploration (thumbnail grid, mass/material/method filters,
 * detail with stress/mass/cost, mass-vs-stiffness scatter) and
 * outcome-to-design insertion as editable solid features. The same
 * studies solve for agents via `cad.generative*` MCP.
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
const CANDIDATE_IDS = [
  'aluminium-6061',
  'aluminium-7075',
  'steel-mild',
  'stainless-304',
  'titanium-ti6al4v',
  'abs',
  'pla',
  'nylon-pa6',
];

function defaultStudy(): CadGenerativeStudy {
  return {
    id: uid('gen'),
    name: 'Generative study',
    divisions: 8,
    iterations: 6,
    objective: 'minimise-mass',
    safetyFactorTarget: 2,
    massTargetFraction: 0.5,
    preserveSelectors: [{ kind: 'face', axis: 0, side: 'min' }],
    obstacleSelectors: [],
    loadCases: [
      {
        id: uid('lc'),
        name: 'Load case 1',
        constraints: [
          { id: uid('c'), kind: 'fixed', selector: { kind: 'face', axis: 0, side: 'min' } },
        ],
        loads: [
          {
            id: uid('l'),
            kind: 'force',
            selector: { kind: 'face', axis: 0, side: 'max' },
            vector: [0, 0, -100],
          },
        ],
      },
    ],
    manufacturing: [
      { id: uid('m'), method: 'additive', direction: [0, 0, 1], overhangAngleDeg: 45 },
      {
        id: uid('m'),
        method: 'milling-3axis',
        toolAccessDirections: [[0, 0, 1]],
        minToolRadiusMm: 2,
      },
      { id: uid('m'), method: 'unrestricted' },
    ],
    materialCandidates: [
      { materialId: 'aluminium-6061', costPerKg: 12 },
      { materialId: 'steel-mild', costPerKg: 3 },
    ],
  };
}

export function GenerativeSection({
  design,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const start = useMutation(trpc.cad.generativeStart.mutationOptions());
  const cancel = useMutation(trpc.cad.generativeCancel.mutationOptions());
  const insert = useMutation(trpc.cad.generativeOutcomeToDesign.mutationOptions());
  const studies = design.generativeStudies ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [materialFilter, setMaterialFilter] = useState<string>('all');
  const [maxMass, setMaxMass] = useState<number | null>(null);
  const study = studies.find((entry) => entry.id === selectedId) ?? studies[0] ?? null;

  const job = useQuery({
    ...trpc.cad.generativeJob.queryOptions({ jobId: jobId ?? '' }),
    enabled: jobId !== null,
    refetchInterval: (query) =>
      (query.state.data as { status?: string } | undefined)?.status === 'running' ? 1000 : false,
  });
  const outcomes = ((job.data?.outcomes ?? []) as CadGenerativeOutcome[]).filter(
    (outcome) =>
      (methodFilter === 'all' || outcome.method === methodFilter) &&
      (materialFilter === 'all' || outcome.materialId === materialFilter) &&
      (maxMass === null || outcome.massGrams <= maxMass),
  );
  const detail = outcomes.find((outcome) => outcome.id === detailId) ?? outcomes[0] ?? null;

  const update = (next: CadGenerativeStudy) =>
    onChange({
      ...design,
      generativeStudies: studies.map((entry) => (entry.id === next.id ? next : entry)),
    });

  const faceSelect = (
    label: string,
    value: { axis?: number | undefined; side?: string | undefined },
    onPick: (axis: number, side: 'min' | 'max') => void,
  ) => (
    <label className="block text-xs text-muted-foreground">
      {label}
      <ChoiceSelect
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
    </label>
  );

  const run = async () => {
    if (!study) return;
    onNotice(null);
    try {
      const started = await start.mutateAsync({ document: design, studyId: study.id });
      setJobId(started.jobId);
      setDetailId(null);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'generative solve failed');
    }
  };

  const toggleMethod = (method: CadGenerativeMethod, enabled: boolean) => {
    if (!study) return;
    update({
      ...study,
      manufacturing: enabled
        ? [
            ...study.manufacturing,
            {
              id: uid('m'),
              method,
              direction: [0, 0, 1],
              overhangAngleDeg: 45,
              toolAccessDirections: [[0, 0, 1]],
              minToolRadiusMm: 2,
            },
          ]
        : study.manufacturing.filter((entry) => entry.method !== method),
    });
  };

  const toggleMaterial = (materialId: string, enabled: boolean) => {
    if (!study) return;
    update({
      ...study,
      materialCandidates: enabled
        ? [...study.materialCandidates, { materialId, costPerKg: 10 }]
        : study.materialCandidates.filter((entry) => entry.materialId !== materialId),
    });
  };

  const loadCase = study?.loadCases[0];
  const maxScatterMass = Math.max(...outcomes.map((o) => o.massGrams), 1);
  const maxScatterStiffness = Math.max(...outcomes.map((o) => o.stiffnessNPerMm), 1);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-muted-foreground">Generative design</div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const next = defaultStudy();
            onChange({ ...design, generativeStudies: [...studies, next] });
            setSelectedId(next.id);
          }}
        >
          <Plus className="size-3" /> Study
        </Button>
      </div>
      {studies.length > 0 && (
        <div className="flex gap-1">
          <ChoiceSelect
            className={selectClass}
            value={study?.id ?? ''}
            onValueChange={(event) => setSelectedId(event)}
            aria-label="Generative study"
          >
            {studies.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </ChoiceSelect>
          {study && (
            <Button
              size="sm"
              variant="ghost"
              aria-label="Delete generative study"
              onClick={() =>
                onChange({
                  ...design,
                  generativeStudies: studies.filter((entry) => entry.id !== study.id),
                })
              }
            >
              <Trash2 className="size-3" />
            </Button>
          )}
        </div>
      )}
      {study && loadCase && (
        <>
          <label className="block text-xs text-muted-foreground">
            Objective
            <ChoiceSelect
              className={selectClass}
              value={study.objective}
              onValueChange={(event) =>
                update({
                  ...study,
                  objective: event as CadGenerativeStudy['objective'],
                })
              }
            >
              <option value="minimise-mass">Minimise mass</option>
              <option value="maximise-stiffness">Maximise stiffness</option>
            </ChoiceSelect>
          </label>
          <div className="grid grid-cols-2 gap-1">
            <div className="block text-xs text-muted-foreground">
              Mass target %
              <NumericInput
                id="cad-generative-mass-target"
                min={5}
                max={100}
                step={1}
                unit="%"
                value={Math.round((study.massTargetFraction ?? 0.5) * 100)}
                onChange={(percent) => update({ ...study, massTargetFraction: percent / 100 })}
                aria-label="Mass target percent"
              />
            </div>
            <div className="block text-xs text-muted-foreground">
              Safety factor target
              <NumericInput
                id="cad-generative-safety-factor"
                min={0.1}
                step={0.1}
                value={study.safetyFactorTarget ?? 2}
                onChange={(safetyFactorTarget) => update({ ...study, safetyFactorTarget })}
                aria-label="Safety factor target"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {faceSelect('Preserve geometry', study.preserveSelectors?.[0] ?? {}, (axis, side) =>
              update({ ...study, preserveSelectors: [{ kind: 'face', axis, side }] }),
            )}
            {faceSelect(
              'Fixed (load case)',
              loadCase.constraints[0]?.selector ?? {},
              (axis, side) =>
                update({
                  ...study,
                  loadCases: [
                    {
                      ...loadCase,
                      constraints: [
                        {
                          id: loadCase.constraints[0]?.id ?? uid('c'),
                          kind: 'fixed',
                          selector: { kind: 'face', axis, side },
                        },
                      ],
                    },
                  ],
                }),
            )}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {faceSelect('Load face', loadCase.loads[0]?.selector ?? {}, (axis, side) =>
              update({
                ...study,
                loadCases: [
                  {
                    ...loadCase,
                    loads: [
                      {
                        id: loadCase.loads[0]?.id ?? uid('l'),
                        kind: 'force',
                        selector: { kind: 'face', axis, side },
                        vector: loadCase.loads[0]?.vector ?? [0, 0, -100],
                      },
                    ],
                  },
                ],
              }),
            )}
            <div className="block text-xs text-muted-foreground">
              Force Z (N)
              <NumericInput
                id="cad-generative-force-z"
                step={0.01}
                value={loadCase.loads[0]?.vector?.[2] ?? -100}
                onChange={(forceZ) =>
                  update({
                    ...study,
                    loadCases: [
                      {
                        ...loadCase,
                        loads: [
                          {
                            id: loadCase.loads[0]?.id ?? uid('l'),
                            kind: 'force',
                            selector: loadCase.loads[0]?.selector ?? {
                              kind: 'face',
                              axis: 0,
                              side: 'max',
                            },
                            vector: [0, 0, forceZ],
                          },
                        ],
                      },
                    ],
                  })
                }
                aria-label="Force Z newtons"
              />
            </div>
          </div>
          <div className="text-xs text-muted-foreground">
            Manufacturing constraints
            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
              {GENERATIVE_METHODS.map((method) => (
                <label key={method} className="flex items-center gap-1">
                  <Checkbox
                    checked={study.manufacturing.some((entry) => entry.method === method)}
                    onCheckedChange={(event) => toggleMethod(method, event)}
                  />
                  {method}
                </label>
              ))}
            </div>
          </div>
          <div className="text-xs text-muted-foreground">
            Material candidates (cost/kg)
            <div className="mt-1 space-y-1">
              {CANDIDATE_IDS.map((materialId) => {
                const material = PHYSICAL_MATERIAL_LIBRARY.find((entry) => entry.id === materialId);
                const candidate = study.materialCandidates.find(
                  (entry) => entry.materialId === materialId,
                );
                if (!material) return null;
                return (
                  <div key={materialId} className="flex items-center gap-1">
                    <label className="flex flex-1 items-center gap-1">
                      <Checkbox
                        checked={Boolean(candidate)}
                        onCheckedChange={(event) => toggleMaterial(materialId, event)}
                      />
                      {material.name}
                    </label>
                    {candidate && (
                      <NumericInput
                        id={`cad-generative-cost-${materialId}`}
                        min={0}
                        step={0.01}
                        className="h-6 w-20"
                        aria-label={`${material.name} cost per kg`}
                        value={candidate.costPerKg ?? 10}
                        onChange={(costPerKg) =>
                          update({
                            ...study,
                            materialCandidates: study.materialCandidates.map((entry) =>
                              entry.materialId === materialId ? { ...entry, costPerKg } : entry,
                            ),
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              onClick={run}
              disabled={start.isPending || job.data?.status === 'running'}
            >
              <Play className="size-3" /> Generate outcomes
            </Button>
            {job.data?.status === 'running' && jobId && (
              <Button size="sm" variant="ghost" onClick={() => cancel.mutate({ jobId })}>
                <Square className="size-3" /> Cancel
              </Button>
            )}
          </div>
          {job.data && (
            <div className="text-xs text-muted-foreground">
              Job {job.data.status}: {job.data.done}/{job.data.total} outcomes
              {job.data.error ? ` — ${job.data.error}` : ''}
              <HonestProgress
                className="mt-1"
                done={job.data.done}
                total={job.data.total > 0 ? job.data.total : undefined}
                stage={`Job ${job.data.status}`}
              />
            </div>
          )}
          {outcomes.length > 0 && (
            <>
              <div className="grid grid-cols-3 gap-1">
                <ChoiceSelect
                  className={selectClass}
                  value={methodFilter}
                  onValueChange={(event) => setMethodFilter(event)}
                  aria-label="Filter by method"
                >
                  <option value="all">All methods</option>
                  {GENERATIVE_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </ChoiceSelect>
                <ChoiceSelect
                  className={selectClass}
                  value={materialFilter}
                  onValueChange={(event) => setMaterialFilter(event)}
                  aria-label="Filter by material"
                >
                  <option value="all">All materials</option>
                  {[...new Set(outcomes.map((o) => o.materialId))].map((materialId) => (
                    <option key={materialId} value={materialId}>
                      {materialId}
                    </option>
                  ))}
                </ChoiceSelect>
                <OptionalNumericInput
                  id="cad-generative-max-mass"
                  min={0}
                  step={1}
                  unit="g"
                  placeholder="Max mass g"
                  aria-label="Filter by maximum mass"
                  value={maxMass}
                  onChange={setMaxMass}
                />
              </div>
              <div className="grid grid-cols-2 gap-1">
                {outcomes.map((outcome) => (
                  <Button
                    variant="outline"
                    size="none"
                    key={outcome.id}
                    type="button"
                    aria-label={`${outcome.materialName} · ${outcome.method}`}
                    className={`rounded-md border p-1 text-start text-xs ${
                      detail?.id === outcome.id ? 'border-primary' : 'border-border'
                    }`}
                    onClick={() => setDetailId(outcome.id)}
                  >
                    {/* Thumbnail SVG renders as a CSS mask over
                        currentColor: the generated markup is never
                        injected as HTML, and the muted tint is kept. */}
                    <span
                      aria-hidden="true"
                      className="block h-12 w-full text-muted-foreground"
                      style={{
                        backgroundColor: 'currentColor',
                        maskImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(outcome.thumbnailSvg)}")`,
                        maskPosition: 'center',
                        maskRepeat: 'no-repeat',
                        maskSize: 'contain',
                      }}
                    />
                    <span className="block font-medium">
                      {outcome.materialName} · {outcome.method}
                    </span>
                    <span className="block text-muted-foreground">
                      {outcome.massGrams.toFixed(1)} g · cost {outcome.estimatedCost.toFixed(2)} ·
                      SF {outcome.minSafetyFactor.toFixed(1)}
                    </span>
                  </Button>
                ))}
              </div>
              <div className="text-xs text-muted-foreground">
                Mass (x) vs stiffness (y)
                <svg viewBox="0 0 100 60" className="mt-1 h-16 w-full rounded border border-border">
                  <title>Outcome comparison scatter</title>
                  {outcomes.map((outcome) => (
                    <circle
                      key={outcome.id}
                      cx={5 + (outcome.massGrams / maxScatterMass) * 90}
                      cy={55 - (outcome.stiffnessNPerMm / maxScatterStiffness) * 50}
                      r={detail?.id === outcome.id ? 3 : 2}
                      className="fill-primary"
                    >
                      <title>
                        {outcome.materialName} {outcome.method}: {outcome.massGrams.toFixed(1)} g,{' '}
                        {outcome.stiffnessNPerMm.toFixed(0)} N/mm, cost{' '}
                        {outcome.estimatedCost.toFixed(2)}
                      </title>
                    </circle>
                  ))}
                </svg>
              </div>
              {detail && (
                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">
                    {detail.materialName} · {detail.method}
                  </div>
                  <div>
                    Mass {detail.massGrams.toFixed(1)} g ({Math.round(detail.massFraction * 100)}%
                    of design space) · volume {detail.volumeMm3.toFixed(0)} mm³
                  </div>
                  <div>
                    Max stress {detail.maxVonMisesMpa.toFixed(1)} MPa · safety factor{' '}
                    {detail.minSafetyFactor.toFixed(2)} · stiffness{' '}
                    {detail.stiffnessNPerMm.toFixed(0)} N/mm
                  </div>
                  <div>
                    Estimated cost {detail.estimatedCost.toFixed(2)} · manufacturability{' '}
                    {Math.round(detail.manufacturability * 100)}%
                  </div>
                  {detail.warnings.map((warning) => (
                    <div key={warning}>Warning: {warning}</div>
                  ))}
                  <Button
                    size="sm"
                    disabled={insert.isPending || !jobId}
                    onClick={async () => {
                      if (!jobId) return;
                      try {
                        const inserted = await insert.mutateAsync({
                          document: design,
                          jobId,
                          outcomeId: detail.id,
                        });
                        onChange(inserted.document as CadDesign);
                        onNotice(
                          `Inserted outcome as ${inserted.featureCount} editable solid feature(s)`,
                        );
                      } catch (error) {
                        onNotice(error instanceof Error ? error.message : 'insert failed');
                      }
                    }}
                  >
                    Insert outcome into design
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

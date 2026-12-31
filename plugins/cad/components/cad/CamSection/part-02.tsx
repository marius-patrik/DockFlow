/** Part 2 of 2 — split from ../CamSection.tsx; entry re-exports all parts. */

import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Play, Plus, Square, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  CadCamOperation,
  CadCamOperationKind,
  CadCamPostId,
  CadCamResult,
  CadCamSetup,
  CadCamSimulation,
  CadDesign,
} from '../../../functions/cad-types';
import { applyCamTemplate, CAM_MACHINES, camToolsForDesign } from '../../../functions/cam';
import { CAD_TOOLPATH_PREVIEW_STROKE_WIDTH_MM } from '../../../functions/canvas-stroke-widths';
import { PHYSICAL_MATERIAL_LIBRARY } from '../../../functions/materials';
import { getCadHost } from '../../cad-host/get-cad-host';
import { CamAdvancedSection } from '../CamAdvancedSection';
import {
  defaultOperation,
  defaultSetup,
  download,
  OP_KINDS,
  POSTS,
  selectClass,
  TURNING_KINDS,
  uid,
} from './part-01';

export function CamSection({
  design,
  onChange,
  onNotice,
}: {
  design: CadDesign;
  onChange: (design: CadDesign) => void;
  onNotice: (message: string | null) => void;
}) {
  const trpc = getCadHost().useCadApi();
  const start = useMutation(trpc.cad.camStart.mutationOptions());
  const cancel = useMutation(trpc.cad.camCancel.mutationOptions());
  const simulate = useMutation(trpc.cad.camSimulate.mutationOptions());
  const post = useMutation(trpc.cad.camPost.mutationOptions());
  const sheet = useMutation(trpc.cad.camSetupSheet.mutationOptions());
  const importTools = useMutation(trpc.cad.camImportTools.mutationOptions());
  const exportTools = useMutation(trpc.cad.camExportTools.mutationOptions());
  const setups = design.camSetups ?? [];
  const tools = camToolsForDesign(design);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [postId, setPostId] = useState<CadCamPostId>('fanuc');
  const [simulation, setSimulation] = useState<CadCamSimulation | null>(null);
  const [newOpKind, setNewOpKind] = useState<CadCamOperationKind>('pocket');
  const setup = setups.find((entry) => entry.id === selectedId) ?? setups[0] ?? null;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const job = useQuery({
    ...trpc.cad.camJob.queryOptions({ jobId: jobId ?? '' }),
    enabled: jobId !== null,
    refetchInterval: (query) =>
      (query.state.data as { status?: string | undefined } | undefined)?.status === 'running'
        ? 800
        : false,
  });
  const result = (job.data?.result ?? null) as CadCamResult | null;
  const stale = Boolean(setup?.generatedHash && result && setup.generatedHash !== result.hash);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !simulation) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { gridX, gridY, heightsMm } = simulation;
    const max = Math.max(...heightsMm);
    const min = Math.min(...heightsMm);
    const image = ctx.createImageData(gridX, gridY);
    for (let i = 0; i < heightsMm.length; i++) {
      const t = max > min ? ((heightsMm[i] ?? min) - min) / (max - min) : 1;
      image.data[i * 4] = Math.round(40 + t * 180);
      image.data[i * 4 + 1] = Math.round(60 + t * 140);
      image.data[i * 4 + 2] = Math.round(90 + t * 90);
      image.data[i * 4 + 3] = 255;
    }
    const offscreen = document.createElement('canvas');
    offscreen.width = gridX;
    offscreen.height = gridY;
    offscreen.getContext('2d')?.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
  }, [simulation]);

  const update = (next: CadCamSetup) =>
    onChange({
      ...design,
      camSetups: setups.map((entry) => (entry.id === next.id ? next : entry)),
    });
  const updateOp = (op: CadCamOperation) =>
    setup &&
    update({ ...setup, operations: setup.operations.map((e) => (e.id === op.id ? op : e)) });

  const run = async () => {
    if (!setup) return;
    onNotice(null);
    try {
      const started = await start.mutateAsync({ document: design, setupId: setup.id });
      setJobId(started.jobId);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : 'CAM generation failed');
    }
  };

  const numberField = (
    label: string,
    value: number,
    onValue: (value: number) => void,
    step = 0.01,
  ) => (
    <label className="block text-xs text-muted-foreground" htmlFor={`cam-${label}`}>
      {label}
      <NumericInput
        id={`cam-${label}`}
        aria-label={label}
        step={step}
        className="h-7 text-xs"
        value={value}
        onChange={onValue}
      />
    </label>
  );

  const previewPaths = (result?.operations ?? []).map((op) => {
    const points = op.moves.filter((m) => m.type !== 'rapid');
    const stride = Math.max(1, Math.floor(points.length / 400));
    return points
      .filter((_, i) => i % stride === 0)
      .map((m) => `${m.x},${-m.y}`)
      .join(' ');
  });
  const allMoves = (result?.operations ?? []).flatMap((op) => op.moves);
  const viewBox = allMoves.length
    ? `${Math.min(...allMoves.map((m) => m.x)) - 5} ${-Math.max(...allMoves.map((m) => m.y)) - 5} ${
        Math.max(...allMoves.map((m) => m.x)) - Math.min(...allMoves.map((m) => m.x)) + 10
      } ${Math.max(...allMoves.map((m) => m.y)) - Math.min(...allMoves.map((m) => m.y)) + 10}`
    : '0 0 100 100';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-muted-foreground">CAM / Manufacturing</div>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const next = defaultSetup();
            onChange({ ...design, camSetups: [...setups, next] });
            setSelectedId(next.id);
          }}
        >
          <Plus className="size-3" /> Setup
        </Button>
      </div>
      {setup && (
        <>
          <ChoiceSelect
            className={selectClass}
            value={setup.id}
            onValueChange={(event) => setSelectedId(event)}
            aria-label="CAM setup"
          >
            {setups.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </ChoiceSelect>
          <div className="grid grid-cols-2 gap-1">
            <label className="block text-xs text-muted-foreground">
              Stock
              <ChoiceSelect
                className={selectClass}
                value={setup.stock.kind}
                onValueChange={(event) =>
                  update({
                    ...setup,
                    stock: {
                      ...setup.stock,
                      kind: event as CadCamSetup['stock']['kind'],
                    },
                  })
                }
              >
                <option value="from-body">From body + offsets</option>
                <option value="box">Box</option>
                <option value="cylinder">Cylinder</option>
              </ChoiceSelect>
            </label>
            <label className="block text-xs text-muted-foreground">
              Machine
              <ChoiceSelect
                className={selectClass}
                value={setup.machineId}
                onValueChange={(event) => update({ ...setup, machineId: event })}
              >
                {CAM_MACHINES.map((machine) => (
                  <option key={machine.id} value={machine.id}>
                    {machine.name}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className="block text-xs text-muted-foreground">
              Material
              <ChoiceSelect
                className={selectClass}
                value={setup.materialId}
                onValueChange={(event) => update({ ...setup, materialId: event })}
              >
                {PHYSICAL_MATERIAL_LIBRARY.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name}
                  </option>
                ))}
              </ChoiceSelect>
            </label>
            <label className="block text-xs text-muted-foreground" htmlFor="cam-fixture">
              Fixture
              <Input
                id="cam-fixture"
                className="h-7 text-xs"
                value={setup.fixtureName ?? ''}
                onChange={(event) => update({ ...setup, fixtureName: event.target.value })}
              />
            </label>
            {numberField('Stock offset X (mm)', setup.stock.offsetMm[0], (v) =>
              update({
                ...setup,
                stock: {
                  ...setup.stock,
                  offsetMm: [v, setup.stock.offsetMm[1], setup.stock.offsetMm[2]],
                },
              }),
            )}
            {numberField('Stock offset top Z (mm)', setup.stock.offsetMm[2], (v) =>
              update({
                ...setup,
                stock: {
                  ...setup.stock,
                  offsetMm: [setup.stock.offsetMm[0], setup.stock.offsetMm[1], v],
                },
              }),
            )}
            {numberField('WCS origin Z (mm)', setup.wcs.originMm[2], (v) =>
              update({
                ...setup,
                wcs: { ...setup.wcs, originMm: [setup.wcs.originMm[0], setup.wcs.originMm[1], v] },
              }),
            )}
            <label className="block text-xs text-muted-foreground">
              WCS axes
              <ChoiceSelect
                className={selectClass}
                value={setup.wcs.axes}
                onValueChange={(event) => update({ ...setup, wcs: { ...setup.wcs, axes: event } })}
              >
                <option value="xyz">XYZ (Z up)</option>
                <option value="xzy">XZY (Y up)</option>
                <option value="yxz">YXZ</option>
              </ChoiceSelect>
            </label>
          </div>

          <div className="space-y-1">
            {setup.operations.map((op) => (
              <div key={op.id} className="rounded-md border border-border p-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium">
                    {op.name} <span className="text-muted-foreground">({op.kind})</span>
                  </span>
                  <div className="flex gap-0.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Save operation as template"
                      onClick={() =>
                        onChange({
                          ...design,
                          camOperationTemplates: [
                            ...(design.camOperationTemplates ?? []),
                            {
                              id: uid('tpl'),
                              name: `${op.name} template`,
                              kind: op.kind,
                              params: {
                                toolId: op.toolId,
                                depthMm: op.depthMm,
                                stepdownMm: op.stepdownMm,
                                stepoverFraction: op.stepoverFraction,
                              },
                            },
                          ],
                        })
                      }
                    >
                      Template
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Delete operation"
                      onClick={() =>
                        update({
                          ...setup,
                          operations: setup.operations.filter((e) => e.id !== op.id),
                        })
                      }
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <label className="block text-xs text-muted-foreground">
                    Tool
                    <ChoiceSelect
                      className={selectClass}
                      value={op.toolId}
                      onValueChange={(event) => updateOp({ ...op, toolId: event })}
                    >
                      {tools.map((tool) => (
                        <option key={tool.id} value={tool.id}>
                          T{tool.toolNumber} {tool.name}
                        </option>
                      ))}
                    </ChoiceSelect>
                  </label>
                  {numberField('Depth (mm)', op.depthMm, (v) => updateOp({ ...op, depthMm: v }))}
                  {numberField('Stepdown (mm)', op.stepdownMm ?? 2.5, (v) =>
                    updateOp({ ...op, stepdownMm: v }),
                  )}
                  {numberField('Stepover (fraction)', op.stepoverFraction ?? 0.45, (v) =>
                    updateOp({ ...op, stepoverFraction: v }),
                  )}
                  {op.surface && (
                    <label className="block text-xs text-muted-foreground">
                      Surface
                      <ChoiceSelect
                        className={selectClass}
                        value={op.surface.kind}
                        onValueChange={(event) =>
                          updateOp({
                            ...op,
                            surface: {
                              ...op.surface,
                              kind: event as NonNullable<CadCamOperation['surface']>['kind'],
                            },
                          })
                        }
                      >
                        {['dome', 'dish', 'wave', 'saddle', 'plane', 'heightfield'].map((entry) => (
                          <option key={entry} value={entry}>
                            {entry}
                          </option>
                        ))}
                      </ChoiceSelect>
                    </label>
                  )}
                  {op.surface &&
                    numberField('Surface amplitude (mm)', op.surface.amplitudeMm ?? 10, (v) =>
                      updateOp({
                        ...op,
                        surface: {
                          ...op.surface,
                          kind: op.surface?.kind ?? 'plane',
                          amplitudeMm: v,
                        },
                      }),
                    )}
                  {op.kind === 'scallop-finishing' &&
                    numberField(
                      'Scallop height (mm)',
                      op.scallopHeightMm ?? 0.01,
                      (v) => updateOp({ ...op, scallopHeightMm: v }),
                      0.001,
                    )}
                  {(op.kind === 'steep-shallow' || op.kind === 'flat-finishing') &&
                    numberField('Slope limit (°)', op.slopeThresholdDeg ?? 35, (v) =>
                      updateOp({ ...op, slopeThresholdDeg: v }),
                    )}
                  {op.kind === 'indexed-3plus2' &&
                    numberField('Work-plane tilt (°)', op.workPlane?.tiltDeg ?? 30, (v) =>
                      updateOp({
                        ...op,
                        workPlane: { tiltDeg: v, rotateDeg: op.workPlane?.rotateDeg ?? 0 },
                      }),
                    )}
                  {op.kind === 'multi-axis-contour' &&
                    numberField('Max tool-axis tilt (°)', op.maxToolAxisDeg ?? 45, (v) =>
                      updateOp({ ...op, maxToolAxisDeg: v }),
                    )}
                  {op.kind === 'thread-turn' &&
                    numberField('Thread pitch (mm)', op.pitchMm ?? 1.5, (v) =>
                      updateOp({ ...op, pitchMm: v }),
                    )}
                  {op.kind === 'thread-turn' &&
                    numberField(
                      'Thread starts',
                      op.threadStarts ?? 1,
                      (v) => updateOp({ ...op, threadStarts: Math.max(1, Math.round(v)) }),
                      1,
                    )}
                  {op.kind === 'probe' && (
                    <label className="block text-xs text-muted-foreground">
                      Probe cycle
                      <ChoiceSelect
                        className={selectClass}
                        value={op.probeKind ?? 'surface'}
                        onValueChange={(event) =>
                          updateOp({
                            ...op,
                            probeKind: event as CadCamOperation['probeKind'],
                          })
                        }
                      >
                        <option value="surface">Surface</option>
                        <option value="edge">Edge</option>
                        <option value="bore">Bore centre</option>
                      </ChoiceSelect>
                    </label>
                  )}
                </div>
                {(design.camOperationTemplates ?? []).filter((t) => t.kind === op.kind).length >
                  0 && (
                  <ChoiceSelect
                    className={selectClass}
                    value=""
                    aria-label="Apply template"
                    onValueChange={(event) => {
                      const template = (design.camOperationTemplates ?? []).find(
                        (t) => t.id === event,
                      );
                      if (template) updateOp(applyCamTemplate(op, template));
                    }}
                  >
                    <option value="">Apply template…</option>
                    {(design.camOperationTemplates ?? [])
                      .filter((t) => t.kind === op.kind)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </ChoiceSelect>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-1">
            <ChoiceSelect
              className={selectClass}
              value={newOpKind}
              onValueChange={(event) => setNewOpKind(event as CadCamOperationKind)}
              aria-label="Operation type"
            >
              {OP_KINDS.map((entry) => (
                <option key={entry.kind} value={entry.kind}>
                  {entry.label}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const entry = OP_KINDS.find((e) => e.kind === newOpKind);
                update({
                  ...setup,
                  lathe:
                    TURNING_KINDS.has(newOpKind) && !setup.lathe
                      ? {
                          chuckDiameterMm: 160,
                          chuckLengthMm: 60,
                          stockDiameterMm: 34,
                          stockLengthMm: 60,
                          maxSpindleRpm: 3000,
                          subSpindle: true,
                        }
                      : setup.lathe,
                  operations: [
                    ...setup.operations,
                    defaultOperation(newOpKind, entry?.toolId ?? 'em6-flat'),
                  ],
                });
              }}
            >
              <Plus className="size-3" /> Operation
            </Button>
          </div>

          <div className="flex flex-wrap gap-1">
            <Button size="sm" onClick={() => void run()} disabled={job.data?.status === 'running'}>
              <Play className="size-3" /> Generate
            </Button>
            {job.data?.status === 'running' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => jobId && void cancel.mutateAsync({ jobId })}
              >
                <Square className="size-3" /> Cancel
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  const out = await simulate.mutateAsync({ document: design, setupId: setup.id });
                  setSimulation(out.simulation as CadCamSimulation);
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'simulation failed');
                }
              }}
            >
              Simulate
            </Button>
            <ChoiceSelect
              className="h-7 rounded-md border border-border bg-background px-1 text-xs"
              value={postId}
              onValueChange={(event) => setPostId(event as CadCamPostId)}
              aria-label="Post processor"
            >
              {POSTS.map((post) => (
                <option key={post} value={post}>
                  {post}
                </option>
              ))}
            </ChoiceSelect>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  const out = await post.mutateAsync({
                    document: design,
                    setupId: setup.id,
                    postId,
                  });
                  download(`${setup.name.replace(/\s+/g, '-').toLowerCase()}.nc`, out.gcode);
                  update({ ...setup, generatedHash: result?.hash ?? setup.generatedHash });
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'post failed');
                }
              }}
            >
              <Download className="size-3" /> G-code
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                try {
                  const out = await sheet.mutateAsync({ document: design, setupId: setup.id });
                  download('setup-sheet.html', out.html, 'text/html');
                } catch (error) {
                  onNotice(error instanceof Error ? error.message : 'setup sheet failed');
                }
              }}
            >
              Setup sheet
            </Button>
          </div>
          {job.data && (
            <div className="text-xs text-muted-foreground">
              Generation {job.data.status}: {job.data.done}/{job.data.total} operations
              {stale ? ' · setup changed since generation (stale)' : ''}
            </div>
          )}
          {result && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <div>
                Machining time {(result.totalTimeSeconds / 60).toFixed(2)} min ·{' '}
                {result.toolChanges} tool change(s)
              </div>
              {result.operations.map((op) => (
                <div key={op.operationId}>
                  {op.name}: T{op.toolNumber} {op.spindleRpm} rpm, {op.feedMmMin} mm/min,{' '}
                  {(op.timeSeconds / 60).toFixed(2)} min
                  {op.metrics
                    ? ` · ${Object.entries(op.metrics)
                        .filter(([key]) => key !== 'moves')
                        .map(([key, value]) => `${key} ${Number(value.toFixed(3))}`)
                        .join(', ')}`
                    : ''}
                </div>
              ))}
              {result.warnings.map((warning) => (
                <div key={warning} className="text-destructive">
                  {warning}
                </div>
              ))}
              <svg
                viewBox={viewBox}
                className="h-28 w-full rounded-md border border-border"
                role="img"
                aria-label="Toolpath preview"
              >
                {previewPaths.map((points, i) => (
                  <polyline
                    key={result.operations[i]?.operationId ?? i}
                    points={points}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={CAD_TOOLPATH_PREVIEW_STROKE_WIDTH_MM}
                  />
                ))}
              </svg>
            </div>
          )}
          {simulation && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <div>
                Removed {(simulation.removedVolumeMm3 / 1000).toFixed(2)} cm³ (
                {((1 - simulation.remainingFraction) * 100).toFixed(1)}% of stock) · gouge{' '}
                {simulation.gougeCells} · holder collisions {simulation.holderCollisions} · rapid in
                stock {simulation.rapidInStockMoves}
              </div>
              {simulation.warnings.map((warning) => (
                <div key={warning} className="text-destructive">
                  {warning}
                </div>
              ))}
              <canvas
                ref={canvasRef}
                width={240}
                height={160}
                className="w-full rounded-md border border-border"
                aria-label="Remaining stock heightmap"
              />
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const base = tools[0];
                if (!base) return;
                onChange({
                  ...design,
                  camTools: [
                    ...(design.camTools ?? []),
                    {
                      ...base,
                      id: uid('tool'),
                      name: `${base.name} copy`,
                      toolNumber: Math.max(...tools.map((t) => t.toolNumber)) + 1,
                    },
                  ],
                });
              }}
            >
              <Plus className="size-3" /> Custom tool
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                const out = await exportTools.mutateAsync({ document: design });
                download('cam-tools.json', out.json, 'application/json');
              }}
            >
              Export tools
            </Button>
            <label className="inline-flex h-7 cursor-pointer items-center rounded-md px-2 text-xs hover:bg-muted">
              Import tools
              <input
                type="file"
                accept=".json"
                className="hidden"
                aria-label="Import tool library"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  try {
                    const out = await importTools.mutateAsync({ json: await file.text() });
                    onChange({ ...design, camTools: out.tools });
                  } catch (error) {
                    onNotice(error instanceof Error ? error.message : 'tool import failed');
                  }
                }}
              />
            </label>
          </div>
        </>
      )}
      <CamAdvancedSection design={design} setup={setup} onNotice={onNotice} />
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Box, ChevronDown, ChevronUp, Circle, Eye, EyeOff, Square, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AccessibilitySection } from '@/components/cad/AccessibilitySection';
import { AssemblySection } from '@/components/cad/AssemblySection';
import { BodiesSection } from '@/components/cad/BodiesSection';
import { CamSection } from '@/components/cad/CamSection';
import { CollaborationSection } from '@/components/cad/CollaborationSection';
import { CustomisationSection } from '@/components/cad/CustomisationSection';
import { DocumentsSection } from '@/components/cad/DocumentsSection';
import { DrawingSection } from '@/components/cad/DrawingSection';
import { DressUpSection } from '@/components/cad/DressUpSection';
import { ElectronicsSection } from '@/components/cad/ElectronicsSection';
import { ExportSection } from '@/components/cad/ExportSection';
import { FormSection } from '@/components/cad/FormSection';
import { GenerativeSection } from '@/components/cad/GenerativeSection';
import { HistorySection } from '@/components/cad/HistorySection';
import { HoleThreadSection } from '@/components/cad/HoleThreadSection';
import { ImportSection } from '@/components/cad/ImportSection';
import { MaterialsSection } from '@/components/cad/MaterialsSection';
import { ModifySection } from '@/components/cad/ModifySection';
import { PatternSection } from '@/components/cad/PatternSection';
import { RenderSection } from '@/components/cad/RenderSection';
import { SheetMetalSection } from '@/components/cad/SheetMetalSection';
import { SimulationSection } from '@/components/cad/SimulationSection';
import { SketchSection } from '@/components/cad/SketchSection';
import { SurfaceSection } from '@/components/cad/SurfaceSection';
import { VerificationSection } from '@/components/cad/VerificationSection';
import { VersionsSection } from '@/components/cad/VersionsSection';
import { ViewportSection } from '@/components/cad/ViewportSection';
import { NumericInput } from '@/components/NumericInput';
import { PanelSidebar } from '@/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@/components/PanelStates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/auth-client';
import {
  cadAnnouncement,
  normalizeCadAccessibility,
  normalizeCadLocale,
} from '@/lib/cad/accessibility';
import {
  cadNewDesignDefaults,
  cadRecoveryIntervalMs,
  formatCadLength,
  normalizeCustomisation,
  snapSketchPoint,
} from '@/lib/cad/customisation';
import { normalizeCadDocumentMeta } from '@/lib/cad/documents';
import { deleteFeatureWithHealing } from '@/lib/cad/history';

import {
  type CadConstraint,
  type CadDesign,
  type CadFeature,
  type CadPointRef,
  type CadRecomputeResult,
  type CadSketchEntity,
  type CadSolidFeature,
  type CadSolveResult,
  constraintEntityIndexes,
  defaultCadDesign,
} from '@/lib/cad-types';

import { useTRPC } from '@/lib/trpc';

import { CONSTRAINT_GLYPHS, nextConstraintId, parseDimensionInput } from './CadToolbarContext';
import { CadViewport } from './CadViewport';
import { useCadToolbar } from './useCadToolbar';

/** CAD editor panel (Fusion parity slices 1-3): sketch + solid feature
 * program, constraint solver + OCCT kernel server-side, three.js
 * viewport, STEP import/export. Tools live in the global toolbar;
 * browser tree + sketch + constraints are the panel's own sidebar. */

export function CadPanel() {
  const { i18n } = useTranslation();
  const { data: session, isPending } = useSession();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [designId, setDesignId] = useState<number | null>(null);
  const [name, setName] = useState('Untitled design');
  const [design, setDesign] = useState<CadDesign>(defaultCadDesign);
  const [result, setResult] = useState<CadRecomputeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftPoints, setDraftPoints] = useState<Array<[number, number]>>([]);
  const [selectedEntities, setSelectedEntities] = useState<number[]>([]);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [solveResult, setSolveResult] = useState<CadSolveResult | null>(null);
  const dragRef = useRef<CadPointRef | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const baseUpdatedAt = useRef<string | undefined>(undefined);
  const saveTimer = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState({ polite: '', assertive: '' });
  const prevFeatureCount = useRef<number | null>(null);
  const prevError = useRef<string | null>(null);
  const announcePrefs = useRef({ accessibility: design.accessibility, language: i18n.language });
  announcePrefs.current = { accessibility: design.accessibility, language: i18n.language };
  const announce = useCallback((event: Parameters<typeof cadAnnouncement>[0]) => {
    const current = announcePrefs.current;
    if (!normalizeCadAccessibility(current.accessibility).prefs.announce) return;
    const next = cadAnnouncement(event, normalizeCadLocale(current.language));
    setAnnouncement((prev) => ({ ...prev, [next.politeness]: next.text }));
  }, []);
  useEffect(() => {
    const count = design.features.length;
    if (prevFeatureCount.current !== null && count > prevFeatureCount.current) {
      const added = design.features[count - 1];
      if (added) announce({ kind: 'feature-created', name: added.name });
    } else if (prevFeatureCount.current !== null && count < prevFeatureCount.current) {
      announce({ kind: 'recompute-ok', featureCount: count });
    }
    prevFeatureCount.current = count;
  }, [design.features, announce]);
  useEffect(() => {
    if (error && error !== prevError.current) {
      announce({ kind: 'recompute-error', message: error });
    }
    prevError.current = error;
  }, [error, announce]);
  useEffect(() => {
    if (solveResult) {
      announce({
        kind: 'solver-state',
        status: solveResult.status,
        dof: solveResult.dof,
      });
    }
  }, [solveResult, announce]);

  const list = useQuery({ ...trpc.cad.list.queryOptions(), enabled: !!session });
  const kernel = useQuery({ ...trpc.cad.kernelStatus.queryOptions(), enabled: !!session });
  const create = useMutation(trpc.cad.create.mutationOptions());
  const save = useMutation(trpc.cad.save.mutationOptions());
  const recompute = useMutation(trpc.cad.recompute.mutationOptions());
  const exportStep = useMutation(trpc.cad.exportStep.mutationOptions());
  const importStep = useMutation(trpc.cad.importStep.mutationOptions());
  const solveSketch = useMutation(trpc.cad.solveSketch.mutationOptions());

  const runRecompute = useCallback(
    async (doc: CadDesign) => {
      try {
        setResult(await recompute.mutateAsync({ document: doc }));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Recompute failed');
      }
    },
    [recompute],
  );

  useEffect(() => {
    if (!session || designId !== null || list.isPending) return;
    void (async () => {
      try {
        const first = list.data?.[0];
        const row = first
          ? await queryClient.fetchQuery(trpc.cad.get.queryOptions({ id: first.id }))
          : await create.mutateAsync({ name: 'Untitled design', document: defaultCadDesign() });
        setDesignId(row.id);
        setName(row.name);
        setDesign(row.document);
        baseUpdatedAt.current = row.updatedAt;
        void runRecompute(row.document);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open design');
      }
    })();
  }, [
    session,
    list.isPending,
    list.data,
    designId,
    create.mutateAsync,
    queryClient.fetchQuery,
    trpc.cad.get.queryOptions,
    runRecompute,
  ]);

  const recoverySave = useMutation(trpc.cad.documents.recoverySave.mutationOptions());
  const designRef = useRef(design);
  designRef.current = design;
  const docMeta = normalizeCadDocumentMeta(design.documentMeta);
  const cadPrefs = normalizeCustomisation(design.customisation).preferences;
  // Crash-recovery snapshot on the autosave interval (§1): the
  // preferences interval (stock 300 s) wins, document meta is fallback.
  const recoveryIntervalMs =
    cadRecoveryIntervalMs(cadPrefs) ?? docMeta.autosave.intervalMinutes * 60_000;
  useEffect(() => {
    if (designId === null || !docMeta.autosave.enabled || docMeta.readOnly) return;
    const timer = window.setInterval(() => {
      void recoverySave
        .mutateAsync({ id: designId, document: designRef.current })
        .catch(() => undefined);
    }, recoveryIntervalMs);
    return () => window.clearInterval(timer);
  }, [
    designId,
    docMeta.autosave.enabled,
    recoveryIntervalMs,
    docMeta.readOnly,
    recoverySave.mutateAsync,
  ]);

  const applyDesign = (next: CadDesign) => {
    setDesign(next);
    void runRecompute(next);
    if (designId === null || normalizeCadDocumentMeta(next.documentMeta).readOnly) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const saved = await save.mutateAsync({
          id: designId,
          document: next,
          baseUpdatedAt: baseUpdatedAt.current,
        });
        baseUpdatedAt.current = saved.updatedAt;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Save failed');
      }
    }, 600);
  };

  const sketch = design.features.find((f) => f.kind === 'sketch');
  const extrude = design.features.find((f) => f.kind === 'extrude');

  const sketchConstraints: CadConstraint[] =
    sketch?.kind === 'sketch' ? (sketch.constraints ?? []) : [];

  /** Solve on the server, then apply solved entities + diagnostics. */
  const applySketch = async (
    entities: CadSketchEntity[],
    constraints: CadConstraint[],
    drag?: { point: CadPointRef; x: number; y: number },
  ) => {
    if (!sketch) return;
    try {
      const solved = await solveSketch.mutateAsync({ entities, constraints, drag });
      setSolveResult(solved);
      applyDesign({
        ...design,
        features: design.features.map((f) =>
          f.id === sketch.id && f.kind === 'sketch'
            ? { ...f, entities: solved.entities, constraints }
            : f,
        ),
      });
      if (!solved.solved) {
        setError(`Conflicting constraints: ${solved.conflictingConstraintIds.join(', ')}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sketch solve failed');
    }
  };

  const setSketchEntities = (entities: CadSketchEntity[], constraints: CadConstraint[] = []) => {
    setSelectedEntities([]);
    void applySketch(entities, constraints);
  };

  const addRectangle = () => {
    const preset = defaultCadDesign().features[0];
    if (preset.kind === 'sketch') setSketchEntities(preset.entities, preset.constraints ?? []);
  };

  const addCircle = () =>
    setSketchEntities(
      [{ type: 'circle', cx: 0, cy: 0, r: 20 }],
      [
        { id: nextConstraintId(), kind: 'fix', point: { entity: 0, point: 'center' }, x: 0, y: 0 },
        { id: nextConstraintId(), kind: 'diameter', entity: 0, value: 40 },
      ],
    );

  const closeDraft = () => {
    if (draftPoints.length < 3) return;
    const entities: CadSketchEntity[] = draftPoints.map(([x1, y1], i) => {
      const [x2, y2] = draftPoints[(i + 1) % draftPoints.length];
      return { type: 'line', x1, y1, x2, y2 };
    });
    // Constraint inference: coincident corners, near-axis lines snap H/V.
    const inferred: CadConstraint[] = entities.flatMap((entity, i) => {
      const list: CadConstraint[] = [
        {
          id: nextConstraintId(),
          kind: 'coincident',
          a: { entity: i, point: 'end' },
          b: { entity: (i + 1) % entities.length, point: 'start' },
        },
      ];
      if (entity.type === 'line' && cadPrefs.sketchInference) {
        if (Math.abs(entity.y2 - entity.y1) <= 1 && Math.abs(entity.x2 - entity.x1) > 5) {
          list.push({ id: nextConstraintId(), kind: 'horizontal', entity: i });
        } else if (Math.abs(entity.x2 - entity.x1) <= 1 && Math.abs(entity.y2 - entity.y1) > 5) {
          list.push({ id: nextConstraintId(), kind: 'vertical', entity: i });
        }
      }
      return list;
    });
    setDraftPoints([]);
    setSketchEntities(entities, inferred);
  };

  const addConstraint = (constraint: CadConstraint) => {
    if (sketch?.kind !== 'sketch') return;
    void applySketch(sketch.entities, [...sketchConstraints, constraint]);
  };

  const addSolidFeature = (feature: CadSolidFeature) => {
    setSelectedFeatureId(feature.id);
    applyDesign({ ...design, features: [...design.features, feature] });
  };

  const updateFeature = (id: string, patch: Partial<CadSolidFeature>) => {
    applyDesign({
      ...design,
      features: design.features.map((f) =>
        f.id === id && f.kind !== 'sketch' ? ({ ...f, ...patch } as CadFeature) : f,
      ),
    });
  };

  const moveFeature = (id: string, delta: number) => {
    const index = design.features.findIndex((f) => f.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= design.features.length) return;
    const features = [...design.features];
    [features[index], features[target]] = [features[target], features[index]];
    applyDesign({ ...design, features });
  };

  const selectedFeature = design.features.find(
    (f): f is CadSolidFeature => f.id === selectedFeatureId && f.kind !== 'sketch',
  );

  const entityPoint = (entity: CadSketchEntity, point: CadPointRef['point']): [number, number] => {
    if (entity.type === 'circle') return [entity.cx, entity.cy];
    if (point === 'start') return [entity.x1, entity.y1];
    if (point === 'end') return [entity.x2, entity.y2];
    if (entity.type === 'arc' && point === 'mid') return [entity.xm, entity.ym];
    return [(entity.x1 + entity.x2) / 2, (entity.y1 + entity.y2) / 2];
  };

  const downloadStep = async () => {
    try {
      const { dataBase64 } = await exportStep.mutateAsync({ document: design });
      const bytes = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/step' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${name || 'design'}.step`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'STEP export failed');
    }
  };

  const uploadStep = async (file: File) => {
    try {
      const buffer = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buffer.length; i += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
      }
      const imported = await importStep.mutateAsync({
        name: file.name.replace(/\.(step|stp)$/i, ''),
        dataBase64: btoa(binary),
      });
      setResult(imported);
      setName(imported.name);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'STEP import failed');
    }
  };

  const newDesign = async () => {
    try {
      const row = await create.mutateAsync({
        name: 'Untitled design',
        document: { ...defaultCadDesign(), ...cadNewDesignDefaults(cadPrefs) },
      });
      setDesignId(row.id);
      setName(row.name);
      setDesign(row.document);
      baseUpdatedAt.current = row.updatedAt;
      void runRecompute(row.document);
      await queryClient.invalidateQueries({ queryKey: trpc.cad.list.queryKey() });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create design');
    }
  };

  useCadToolbar({
    design,
    sketch,
    extrude,
    sketchConstraints,
    selectedEntities,
    draftPoints,
    result,
    cadPrefs,
    fileRef,
    addRectangle,
    addCircle,
    closeDraft,
    addConstraint,
    addSolidFeature,
    setSketchEntities,
    applyDesign,
    setError,
    newDesign,
    downloadStep,
    entityPoint,
  });

  if (isPending) return <PanelLoading label="Loading CAD…" />;
  if (!session) return <SignInRequired />;

  return (
    <div className="flex h-full min-h-0">
      <div className="sr-only" role="status" aria-live="polite">
        {announcement.polite}
      </div>
      <div className="sr-only" role="alert" aria-live="assertive">
        {announcement.assertive}
      </div>
      <PanelSidebar
        id="cad"
        side="left"
        defaultWidth={256}
        className="flex flex-col gap-3 overflow-y-auto border-r border-border p-3"
      >
        <Input
          value={name}
          aria-label="Design name"
          onChange={(event) => setName(event.target.value)}
          onBlur={() => {
            if (designId !== null) {
              void save
                .mutateAsync({ id: designId, name, baseUpdatedAt: baseUpdatedAt.current })
                .then((saved) => {
                  baseUpdatedAt.current = saved.updatedAt;
                })
                .catch(() => undefined);
            }
          }}
        />
        <div className="text-xs text-muted-foreground">
          {kernel.data?.installed
            ? `Kernel: OpenCascade (server)`
            : 'Kernel: not installed on server'}
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">Timeline</div>
          <ul className="space-y-1">
            {design.features.map((feature, featureIndex) => {
              const state = result?.featureStates.find((f) => f.featureId === feature.id);
              const suppressed = feature.kind !== 'sketch' && feature.suppressed;
              const rolledBack =
                design.timelineMarker !== undefined && featureIndex >= design.timelineMarker;
              const inCollapsedGroup = (design.featureGroups ?? []).some(
                (group) => group.collapsed && group.featureIds.includes(feature.id),
              );
              if (inCollapsedGroup) return null;
              return (
                <li
                  key={feature.id}
                  className={cn(
                    'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-sm',
                    selectedFeatureId === feature.id && 'bg-muted',
                    (suppressed || rolledBack) && 'opacity-50',
                    state?.status === 'error' && 'text-destructive',
                    state?.status === 'warning' && 'text-warning',
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    aria-label={`Select ${feature.name}`}
                    onClick={() => setSelectedFeatureId(feature.id)}
                  >
                    <Box className="size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{feature.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {state?.status === 'error' || state?.status === 'warning'
                        ? state.status
                        : rolledBack
                          ? 'rolled back'
                          : feature.kind}
                    </span>
                  </button>
                  {feature.kind !== 'sketch' && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`${suppressed ? 'Unsuppress' : 'Suppress'} ${feature.name}`}
                        onClick={() => updateFeature(feature.id, { suppressed: !suppressed })}
                      >
                        {suppressed ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Move ${feature.name} earlier`}
                        onClick={() => moveFeature(feature.id, -1)}
                      >
                        <ChevronUp className="size-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Move ${feature.name} later`}
                        onClick={() => moveFeature(feature.id, 1)}
                      >
                        <ChevronDown className="size-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1"
                        aria-label={`Delete ${feature.name}`}
                        onClick={() => {
                          const healed = deleteFeatureWithHealing(design, feature.id);
                          applyDesign(healed.document);
                          if (healed.healed.length > 0) {
                            setError(`Deleted ${feature.name}: ${healed.healed.join('; ')}`);
                          }
                        }}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {selectedFeature && (
            <div className="mt-2 space-y-1">
              <div className="text-xs font-medium text-muted-foreground">
                {selectedFeature.name} ({selectedFeature.kind})
              </div>
              {Object.entries(selectedFeature)
                .filter(([key, value]) => typeof value === 'number' && key !== 'id')
                .map(([key, value]) => (
                  <label
                    key={key}
                    htmlFor={`cad-feature-${key}`}
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <span className="w-24 shrink-0 truncate">{key}</span>
                    <NumericInput
                      id={`cad-feature-${key}`}
                      className="h-6 text-xs"
                      step={0.01}
                      value={value as number}
                      onChange={(next) =>
                        updateFeature(selectedFeature.id, {
                          [key]: next,
                        } as Partial<CadSolidFeature>)
                      }
                    />
                  </label>
                ))}
              {Object.entries(selectedFeature)
                .filter(
                  ([, value]) => Array.isArray(value) && value.every((v) => typeof v === 'number'),
                )
                .map(([key, value]) => (
                  <div key={key} className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="w-24 shrink-0 truncate">{key}</span>
                    {(value as number[]).map((entry, index) => (
                      <NumericInput
                        // biome-ignore lint/suspicious/noArrayIndexKey: tuple position is the identity
                        key={index}
                        id={`cad-feature-${key}-${index}`}
                        aria-label={`${key} ${index + 1}`}
                        className="h-6 text-xs"
                        step={0.01}
                        value={entry}
                        onChange={(next) => {
                          const tuple = [...(value as number[])];
                          tuple[index] = next;
                          updateFeature(selectedFeature.id, {
                            [key]: tuple,
                          } as Partial<CadSolidFeature>);
                        }}
                      />
                    ))}
                  </div>
                ))}
            </div>
          )}
          {(result?.referenceGeometry.length ?? 0) > 0 && (
            <div className="mt-3">
              <div className="mb-1 text-xs font-medium text-muted-foreground">
                Reference geometry
              </div>
              <ul className="space-y-1">
                {result?.referenceGeometry.map((entry) => (
                  <li
                    key={entry.id}
                    className={cn(
                      'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-xs',
                      !entry.visible && 'opacity-50',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                    <span className="text-muted-foreground">
                      {entry.kind.replace('construction', '').toLowerCase()}{' '}
                      {entry.origin.map((v) => v.toFixed(0)).join(', ')}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1"
                      aria-label={`${entry.visible ? 'Hide' : 'Show'} ${entry.name}`}
                      onClick={() =>
                        updateFeature(entry.id, {
                          visible: !entry.visible,
                        } as Partial<CadSolidFeature>)
                      }
                    >
                      {entry.visible ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-3">
            <HistorySection
              design={design}
              selectedFeatureId={selectedFeatureId}
              warnings={result?.warnings ?? []}
              onChange={applyDesign}
              onNotice={setError}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            Sketch (click to add profile points, mm)
          </div>
          <svg
            viewBox="-60 -45 120 90"
            className="w-full cursor-crosshair rounded-md border border-border bg-muted/30"
            role="img"
            aria-label="Sketch canvas"
            onKeyDown={(event) => {
              if (event.key === 'Enter') closeDraft();
            }}
            onClick={(event) => {
              const rect = event.currentTarget.getBoundingClientRect();
              const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
              const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
              setDraftPoints((points) => [
                ...points,
                snapSketchPoint(cadPrefs, [x, y], points[points.length - 1]),
              ]);
            }}
            onPointerUp={(event) => {
              const drag = dragRef.current;
              dragRef.current = null;
              if (!drag || sketch?.kind !== 'sketch') return;
              const rect = event.currentTarget.getBoundingClientRect();
              const x = ((event.clientX - rect.left) / rect.width) * 120 - 60;
              const y = -(((event.clientY - rect.top) / rect.height) * 90 - 45);
              void applySketch(sketch.entities, sketchConstraints, { point: drag, x, y });
            }}
          >
            {sketch?.kind === 'sketch' &&
              sketch.entities.map((entity, index) => {
                const stroke = selectedEntities.includes(index)
                  ? 'var(--info)'
                  : solveResult?.unconstrainedEntities.includes(index)
                    ? 'var(--warning)'
                    : solveResult?.status === 'fully-constrained'
                      ? 'var(--success)'
                      : 'currentColor';
                const select = (event: React.MouseEvent) => {
                  event.stopPropagation();
                  setSelectedEntities((current) =>
                    current.includes(index)
                      ? current.filter((i) => i !== index)
                      : [...current.slice(-1), index],
                  );
                };
                return (
                  <g key={JSON.stringify(entity)}>
                    {entity.type === 'circle' ? (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <circle
                        cx={entity.cx}
                        cy={-entity.cy}
                        r={entity.r}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    ) : entity.type === 'line' ? (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <line
                        x1={entity.x1}
                        y1={-entity.y1}
                        x2={entity.x2}
                        y2={-entity.y2}
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    ) : (
                      // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                      <path
                        d={`M ${entity.x1} ${-entity.y1} Q ${entity.xm} ${-entity.ym} ${entity.x2} ${-entity.y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={1.4}
                        role="img"
                        tabIndex={-1}
                        aria-label={`Sketch entity ${index + 1}`}
                        onClick={select}
                      />
                    )}
                    {(['start', 'end'] as const).map((point) => {
                      const [px, py] = entityPoint(entity, point);
                      return (
                        // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: sketch entity selection/drag surface
                        <circle
                          key={point}
                          cx={px}
                          cy={-py}
                          r={1.6}
                          fill={stroke}
                          role="img"
                          tabIndex={-1}
                          aria-label={`Drag entity ${index + 1} ${point}`}
                          className="cursor-move"
                          onPointerDown={(event) => {
                            event.stopPropagation();
                            dragRef.current = { entity: index, point };
                          }}
                          onClick={(event) => event.stopPropagation()}
                        />
                      );
                    })}
                  </g>
                );
              })}
            {sketch?.kind === 'sketch' &&
              sketchConstraints.map((constraint) => {
                const first = constraintEntityIndexes(constraint)[0];
                const entity = sketch.entities[first];
                if (!entity) return null;
                const [gx, gy] = entityPoint(entity, 'mid');
                const conflicting = solveResult?.conflictingConstraintIds.includes(constraint.id);
                const redundant = solveResult?.redundantConstraintIds.includes(constraint.id);
                return (
                  <text
                    key={constraint.id}
                    x={gx + 1}
                    y={-gy - 1}
                    fontSize={4}
                    fill={
                      conflicting
                        ? 'var(--destructive)'
                        : redundant
                          ? 'var(--warning)'
                          : 'var(--muted-foreground)'
                    }
                  >
                    {CONSTRAINT_GLYPHS[constraint.kind]}
                    {'value' in constraint
                      ? ` ${constraint.driven ? `(${constraint.value.toFixed(1)})` : constraint.value.toFixed(1)}`
                      : ''}
                  </text>
                );
              })}
            {draftPoints.map(([x, y]) => (
              <circle key={`draft-${x}-${y}`} cx={x} cy={-y} r={1.4} fill="currentColor" />
            ))}
          </svg>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="outline" onClick={addRectangle}>
              <Square /> Rectangle
            </Button>
            <Button size="sm" variant="outline" onClick={addCircle}>
              <Circle /> Circle
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={draftPoints.length < 3}
              onClick={closeDraft}
            >
              Close
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={draftPoints.length === 0}
              onClick={() => setDraftPoints([])}
              aria-label="Clear draft points"
            >
              <Trash2 />
            </Button>
          </div>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium text-muted-foreground">
            Constraints
            {solveResult
              ? ` — ${solveResult.status}, ${solveResult.dof} DOF`
              : ' — select entities, then Constrain'}
          </div>
          {solveResult && solveResult.redundantConstraintIds.length > 0 && (
            <div className="mb-1 text-xs text-warning">
              Redundant: {solveResult.redundantConstraintIds.join(', ')}
            </div>
          )}
          {solveResult && solveResult.conflictingConstraintIds.length > 0 && (
            <div className="mb-1 text-xs text-destructive">
              Conflicting: {solveResult.conflictingConstraintIds.join(', ')}
            </div>
          )}
          <ul className="space-y-1">
            {sketchConstraints
              .filter(
                (constraint) =>
                  selectedEntities.length === 0 ||
                  constraintEntityIndexes(constraint).some((i) => selectedEntities.includes(i)),
              )
              .map((constraint) => (
                <li
                  key={constraint.id}
                  className={cn(
                    'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-xs',
                    solveResult?.conflictingConstraintIds.includes(constraint.id) &&
                      'text-destructive',
                    solveResult?.redundantConstraintIds.includes(constraint.id) && 'text-warning',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {CONSTRAINT_GLYPHS[constraint.kind]} {constraint.kind}
                  </span>
                  {'value' in constraint && (
                    <>
                      <Input
                        className="h-6 w-20 text-xs"
                        aria-label={`${constraint.kind} dimension`}
                        defaultValue={String(
                          solveResult?.dimensionValues.find((d) => d.id === constraint.id)?.value ??
                            constraint.value,
                        )}
                        onBlur={(event) => {
                          const value = parseDimensionInput(event.target.value);
                          if (value === null || sketch?.kind !== 'sketch') return;
                          void applySketch(
                            sketch.entities,
                            sketchConstraints.map((c) =>
                              c.id === constraint.id && 'value' in c ? { ...c, value } : c,
                            ),
                          );
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-1 text-xs"
                        aria-label="Toggle driven dimension"
                        onClick={() => {
                          if (sketch?.kind !== 'sketch') return;
                          void applySketch(
                            sketch.entities,
                            sketchConstraints.map((c) =>
                              c.id === constraint.id && 'value' in c
                                ? { ...c, driven: !c.driven }
                                : c,
                            ),
                          );
                        }}
                      >
                        {constraint.driven ? '(ref)' : 'drive'}
                      </Button>
                    </>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-1"
                    aria-label={`Delete ${constraint.kind} constraint`}
                    onClick={() => {
                      if (sketch?.kind !== 'sketch') return;
                      void applySketch(
                        sketch.entities,
                        sketchConstraints.filter((c) => c.id !== constraint.id),
                      );
                    }}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </li>
              ))}
          </ul>
        </div>
        {extrude?.kind === 'extrude' && (
          <label
            htmlFor="cad-extrude-depth"
            className="block text-xs font-medium text-muted-foreground"
          >
            Extrude depth (mm)
            <NumericInput
              id="cad-extrude-depth"
              className="mt-1"
              step={0.1}
              unit="mm"
              value={extrude.depth}
              onChange={(depth) => {
                if (depth === 0) return;
                applyDesign({
                  ...design,
                  features: design.features.map((f) =>
                    f.id === extrude.id && f.kind === 'extrude' ? { ...f, depth } : f,
                  ),
                });
              }}
            />
          </label>
        )}
        {result && (
          <div className="space-y-1 text-xs text-muted-foreground">
            <div>Volume: {result.mass.volume.toFixed(1)} mm³</div>
            <div>Area: {result.mass.area.toFixed(1)} mm²</div>
            <div>Inertia: {result.mass.inertia.map((v) => v.toExponential(2)).join(' / ')} mm⁵</div>
            <div>
              Centroid: {result.mass.centroid.map((v) => formatCadLength(cadPrefs, v)).join(', ')}
            </div>
            <div>
              Size:{' '}
              {result.mass.bbox.max
                .map((value, i) => formatCadLength(cadPrefs, value - result.mass.bbox.min[i]))
                .join(' × ')}
            </div>
          </div>
        )}
        <MaterialsSection
          design={design}
          volumeMm3={result?.mass.volume ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <SimulationSection design={design} onChange={applyDesign} onNotice={setError} />
        <GenerativeSection design={design} onChange={applyDesign} onNotice={setError} />
        <CamSection design={design} onChange={applyDesign} onNotice={setError} />
        <DrawingSection
          design={design}
          designName={name}
          bbox={result?.mass.bbox ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <RenderSection
          design={design}
          designName={name}
          onChange={applyDesign}
          onNotice={setError}
        />
        <ElectronicsSection
          design={design}
          designName={name}
          bbox={result?.mass.bbox ?? null}
          onChange={applyDesign}
          onNotice={setError}
        />
        <CustomisationSection
          design={design}
          designName={name}
          onChange={applyDesign}
          onNotice={setError}
        />
        <AccessibilitySection
          design={design}
          onChange={applyDesign}
          onSelectFeature={setSelectedFeatureId}
        />
        <AssemblySection
          design={design}
          savedDesigns={list.data ?? []}
          currentDesignId={designId}
          onChange={applyDesign}
        />
        <SheetMetalSection
          design={design}
          onApplyRule={(rule) => applyDesign({ ...design, sheetMetalRule: rule })}
        />
        <DocumentsSection
          design={design}
          designId={designId}
          onChange={applyDesign}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <VersionsSection
          designId={designId}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <CollaborationSection
          design={design}
          designId={designId}
          designName={name}
          selectedFeatureId={selectedFeatureId}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <ImportSection
          design={design}
          designId={designId}
          savedDesigns={list.data ?? []}
          onChange={applyDesign}
          onNotice={setError}
          onOpen={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            void runRecompute(row.document);
            void list.refetch();
          }}
        />
        <SketchSection design={design} onChange={applyDesign} />
        <HoleThreadSection design={design} onChange={applyDesign} />
        <DressUpSection design={design} onChange={applyDesign} />
        <PatternSection design={design} onChange={applyDesign} />
        <ModifySection design={design} onChange={applyDesign} />
        <SurfaceSection design={design} onChange={applyDesign} />
        <BodiesSection
          design={design}
          bodies={result?.bodies}
          onChange={applyDesign}
          onNotice={setError}
        />
        <FormSection design={design} onChange={applyDesign} />
        <ViewportSection
          design={design}
          result={result}
          selectedFeatureId={selectedFeatureId}
          onChange={applyDesign}
        />
        <ExportSection design={design} designName={name} onNotice={setError} />
        <VerificationSection onNotice={setError} />
        {(list.data?.length ?? 0) > 1 && (
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Designs</div>
            <ul className="space-y-1">
              {list.data?.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={cn(
                      'w-full truncate rounded-md px-2 py-1 text-left text-sm hover:bg-muted',
                      row.id === designId && 'bg-muted font-medium',
                    )}
                    onClick={async () => {
                      const opened = await queryClient.fetchQuery(
                        trpc.cad.get.queryOptions({ id: row.id }),
                      );
                      setDesignId(opened.id);
                      setName(opened.name);
                      setDesign(opened.document);
                      baseUpdatedAt.current = opened.updatedAt;
                      void runRecompute(opened.document);
                    }}
                  >
                    {row.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </PanelSidebar>
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <PanelError title="CAD" error={error} onRetry={() => void runRecompute(design)} />
        )}
        <CadViewport result={result} design={design} />
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".step,.stp"
        className="hidden"
        aria-label="Import STEP file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void uploadStep(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}

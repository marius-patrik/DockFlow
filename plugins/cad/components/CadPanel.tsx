import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { NumericInput } from '@dockflow/lib/components/NumericInput';
import { PanelSidebar } from '@dockflow/lib/components/PanelSidebar';
import { PanelError, PanelLoading, SignInRequired } from '@dockflow/lib/components/PanelStates';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Box, ChevronDown, ChevronUp, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  cadAnnouncement,
  normalizeCadAccessibility,
  normalizeCadLocale,
} from '../functions/accessibility';
import {
  type CadConstraint,
  type CadDesign,
  type CadFeature,
  type CadPointRef,
  type CadRecomputeResult,
  type CadSketchEntity,
  type CadSolidFeature,
  type CadSolveResult,
  defaultCadDesign,
} from '../functions/cad-types';
import {
  cadNewDesignDefaults,
  cadRecoveryIntervalMs,
  formatCadLength,
  normalizeCustomisation,
} from '@dockflow/plugin-cad/functions/customisation';
import { normalizeCadDocumentMeta } from '@dockflow/plugin-cad/functions/documents';
import { deleteFeatureWithHealing } from '@dockflow/plugin-cad/functions/history';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cn } from 'cn';
import { Box, ChevronDown, ChevronUp, Eye, EyeOff, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CadConstraintList } from '@/components/cad/CadConstraintList';
import { CadSections } from '@/components/cad/CadSections';
import { CadSketchCanvas } from '@/components/cad/CadSketchCanvas';
import { HistorySection } from '@/components/cad/HistorySection';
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
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import { fetchAllCadPages } from '@/lib/fetch-all-cad-pages';

import { useTRPC } from '@/lib/trpc';
} from '../functions/customisation';
import { normalizeCadDocumentMeta } from '../functions/documents';
import { deleteFeatureWithHealing } from '../functions/history';
import { nextConstraintId } from './CadToolbarContext';
import { CadViewport } from './CadViewport';
import { CadConstraintList } from './cad/CadConstraintList';
import { CadSections } from './cad/CadSections';
import { CadSketchCanvas } from './cad/CadSketchCanvas';
import { HistorySection } from './cad/HistorySection';
import { getCadHost } from './cad-host/get-cad-host';
import { useCadToolbar } from './useCadToolbar';

/** Tuple components (position/rotation/size/…) are identified by their
 * component name, which is also their stable React key. */
function tupleComponentName(index: number): string {
  return ['x', 'y', 'z', 'w'][index] ?? `component-${index}`;
}

/** CAD editor panel (Fusion parity slices 1-3): sketch + solid feature
 * program, constraint solver + OCCT kernel server-side, three.js
 * viewport, STEP import/export. Tools live in the global toolbar;
 * browser tree + sketch + constraints are the panel's own sidebar. */

export function CadPanel() {
  const { i18n } = useTranslation();
  const { data: session, isPending } = getCadHost().useSession();
  const trpc = getCadHost().useCadApi();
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

  const list = useQuery({
    queryKey: trpc.cad.list.queryKey(),
    queryFn: () =>
      fetchAllCadPages<{ id: number; name: string; updatedAt: string }>((cursor) =>
        queryClient.fetchQuery(
          trpc.cad.list.queryOptions({ limit: 50, ...(cursor ? { cursor } : {}) }),
        ),
      ),
    enabled: !!session,
  });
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
    fireAndForget(
      'open cad design',
      (async () => {
        try {
          const first = list.data?.[0];
          const row = first
            ? await queryClient.fetchQuery(trpc.cad.get.queryOptions({ id: first.id }))
            : await create.mutateAsync({ name: 'Untitled design', document: defaultCadDesign() });
          setDesignId(row.id);
          setName(row.name);
          setDesign(row.document);
          baseUpdatedAt.current = row.updatedAt;
          fireAndForget('run cad recompute', runRecompute(row.document));
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Could not open design');
        }
      })(),
    );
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
        .catch((error) => {
          reportCaughtError('autosave cad recovery', error);
          return undefined;
        });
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
    fireAndForget('run cad recompute', runRecompute(next));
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
    fireAndForget('apply cad sketch', applySketch(entities, constraints));
  };

  const addRectangle = () => {
    const preset = defaultCadDesign().features[0];
    if (preset?.kind === 'sketch') setSketchEntities(preset.entities, preset.constraints ?? []);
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
      const [x2, y2] = draftPoints[(i + 1) % draftPoints.length] ?? [x1, y1];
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
    fireAndForget(
      'apply cad sketch',
      applySketch(sketch.entities, [...sketchConstraints, constraint]),
    );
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
    const currentItem = features[index];
    const nextItem = features[target];
    if (currentItem === undefined || nextItem === undefined) return;
    features[index] = nextItem;
    features[target] = currentItem;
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
      fireAndForget('run cad recompute', runRecompute(row.document));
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
        className="flex flex-col gap-3 overflow-y-auto border-e border-border p-3"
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
                .catch((error) => {
                  reportCaughtError('rename cad design', error);
                  return undefined;
                });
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
                  data-highlight-active={selectedFeatureId === feature.id || undefined}
                  className={cn(
                    'flex items-center gap-1 rounded-md bg-muted/50 px-2 py-1 text-sm',
                    (suppressed || rolledBack) && 'opacity-50',
                    state?.status === 'error' && 'text-destructive',
                    state?.status === 'warning' && 'text-warning',
                  )}
                >
                  <Button
                    variant="plain"
                    size="none"
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-2 text-start"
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
                  </Button>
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
                        key={`${selectedFeature.id}-${key}-${tupleComponentName(index)}`}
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
        <CadSketchCanvas
          sketch={sketch}
          sketchConstraints={sketchConstraints}
          selectedEntities={selectedEntities}
          setSelectedEntities={setSelectedEntities}
          solveResult={solveResult}
          draftPoints={draftPoints}
          setDraftPoints={setDraftPoints}
          cadPrefs={cadPrefs}
          dragRef={dragRef}
          closeDraft={closeDraft}
          addRectangle={addRectangle}
          addCircle={addCircle}
          applySketch={applySketch}
          entityPoint={entityPoint}
        />
        <CadConstraintList
          sketch={sketch}
          sketchConstraints={sketchConstraints}
          selectedEntities={selectedEntities}
          solveResult={solveResult}
          applySketch={applySketch}
        />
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
                .map((value, i) =>
                  formatCadLength(cadPrefs, value - (result.mass.bbox.min[i] ?? value)),
                )
                .join(' × ')}
            </div>
          </div>
        )}
        <CadSections
          design={design}
          name={name}
          designId={designId}
          result={result}
          savedDesigns={list.data ?? []}
          selectedFeatureId={selectedFeatureId}
          applyDesign={applyDesign}
          onNotice={setError}
          onSelectFeature={setSelectedFeatureId}
          onOpenDesign={(row) => {
            setDesignId(row.id);
            setName(row.name);
            setDesign(row.document);
            baseUpdatedAt.current = row.updatedAt;
            fireAndForget('run cad recompute', runRecompute(row.document));
            fireAndForget('refetch cad designs', list.refetch());
          }}
        />
        {(list.data?.length ?? 0) > 1 && (
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">Designs</div>
            <ul className="space-y-1">
              {list.data?.map((row) => (
                <li key={row.id}>
                  <Button
                    variant="row"
                    size="none"
                    type="button"
                    aria-current={row.id === designId || undefined}
                    data-highlight-active={row.id === designId || undefined}
                    className={cn(
                      'w-full truncate rounded-md px-2 py-1 text-start text-sm hover:bg-muted',
                      row.id === designId && 'font-medium',
                    )}
                    onClick={async () => {
                      const opened = await queryClient.fetchQuery(
                        trpc.cad.get.queryOptions({ id: row.id }),
                      );
                      setDesignId(opened.id);
                      setName(opened.name);
                      setDesign(opened.document);
                      baseUpdatedAt.current = opened.updatedAt;
                      fireAndForget('run cad recompute', runRecompute(opened.document));
                    }}
                  >
                    {row.name}
                  </Button>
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

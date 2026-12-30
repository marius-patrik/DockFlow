/** Part 1 of 1 — split from ../FlowPanel.tsx; entry re-exports all parts. */

import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@dockflow/lib/components/ui/dialog';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from '@dockflow/lib/components/ui/resizable';
import { toast } from '@dockflow/lib/components/ui/toast';
import { VersionHistoryDialog } from '@dockflow/lib/components/version-history-dialog';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { advanceSaveBase } from '@dockflow/lib/save-queue/advance-save-base';
import { createRevisionedSaveQueue } from '@dockflow/lib/save-queue/create-revisioned-save-queue';
import type { RevisionedSaveQueue } from '@dockflow/lib/save-queue/save-queue-types';
import { saveWithConflictRetry } from '@dockflow/lib/save-queue/save-with-conflict-retry';
import { nextSaveState, type SaveState } from '@dockflow/lib/save-state/next-save-state';
import { useSetting } from '@dockflow/lib/settings';
import { useResolvedTheme } from '@dockflow/lib/shell-host/use-resolved-theme';
import { recordRecentEntity } from '@dockflow/lib/switcher/record-recent-entity';
import { recordVersion } from '@dockflow/lib/version-history/version-history-store';
import {
  applyDiagramStylePreset,
  type DiagramComment,
  generateMermaid,
  parseDiagramComments,
  parseMermaid,
  removeDiagramComment,
  upsertDiagramComment,
  type VisualModel,
} from '@dockflow/plugin-diagram/functions/diagram-model';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type ComponentType,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { blankDiagram } from '@/components/flow/blank-diagram';
import { DiagramLoading } from '@/components/flow/DiagramLoading';
import { DiagramCommentsDialog } from '@/components/flow/diagram-comments-dialog';
import type { DiagramItem } from '@/components/flow/diagram-item';
import { DiagramTemplateGallery } from '@/components/flow/diagram-template-gallery';
import { isUntouchedBlank } from '@/components/flow/is-untouched-blank';
import { isUntouchedSample } from '@/components/flow/is-untouched-sample';
import { loadDiagramMode } from '@/components/flow/load-diagram-mode';
import { loadLocalDiagrams } from '@/components/flow/load-local-diagrams';
import { newDiagramKey } from '@/components/flow/new-diagram-key';
import { renderDiagramSvg } from '@/components/flow/render-diagram-svg';
import { saveLocalDiagrams } from '@/components/flow/save-local-diagrams';
import { storeDiagramMode } from '@/components/flow/store-diagram-mode';
import { useDiagramExport } from '@/components/flow/use-diagram-export';
import { useFlowContributions } from '@/components/flow/use-flow-contributions';
import { focusFormField } from '@/components/focus-form-field';
import { FormErrorSummary } from '@/components/form-error-summary';
import { RequiredMark } from '@/components/required-mark';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { toast } from '@/components/ui/toast';
import { VersionHistoryDialog } from '@/components/version-history-dialog';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { reportCaughtError } from '@/lib/caught-error/report-caught-error';
import {
  applyDiagramStylePreset,
  type DiagramComment,
  generateMermaid,
  parseDiagramComments,
  parseMermaid,
  removeDiagramComment,
  upsertDiagramComment,
  type VisualModel,
} from '@/lib/diagram-model';
import { collectFormErrors } from '@/lib/form-errors/collect-form-errors';
import { advanceSaveBase } from '@/lib/save-queue/advance-save-base';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import type { RevisionedSaveQueue } from '@/lib/save-queue/save-queue-types';
import { saveWithConflictRetry } from '@/lib/save-queue/save-with-conflict-retry';
import { nextSaveState, type SaveState } from '@/lib/save-state/next-save-state';
import { recordRecentEntity } from '@/lib/switcher/record-recent-entity';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { useSetting } from '@/lib/use-setting';
import { recordVersion } from '@/lib/version-history/record-version';
import { useAppStore } from '@/store/app-store';

export function FlowPanel() {
  const { t } = useTranslation();
  const resolvedTheme = useResolvedTheme();
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const host = getDiagramHost();
  const diagramsApi = host.useDiagramsApi();
  const queryClient = useQueryClient();
  const { data: session } = host.useSession();
  const initial = useMemo(loadLocalDiagrams, []);
  const [diagrams, setDiagrams] = useState<DiagramItem[]>(initial.diagrams);
  const [currentKey, setCurrentKey] = useState<string | null>(
    initial.currentKey ?? initial.diagrams[0]?.key ?? null,
  );
  const [svg, setSvg] = useState<string>('');
  const [rendering, setRendering] = useState(true);
  const [CodeEditor, setCodeEditor] = useState<ComponentType<{
    value: string;
    onChange: (value: string) => void;
  }> | null>(null);
  const editorFocusedRef = useRef(false);
  const pendingEditorRef = useRef<ComponentType<{
    value: string;
    onChange: (value: string) => void;
  }> | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [mode, setModeState] = useState<'visual' | 'code'>(loadDiagramMode);
  const [noticeDismissedKey, setNoticeDismissedKey] = useState<string | null>(null);
  const [VisualEditor, setVisualEditor] = useState<ComponentType<{
    model: VisualModel;
    warnings: string[];
    onModelChange: (model: VisualModel) => void;
    registerFlush: (flush: (() => void) | null) => void;
    onOpenCode: () => void;
    documentKey?: string;
    peerName?: string;
  }> | null>(null);
  const visualFlushRef = useRef<(() => void) | null>(null);
  const latestCodeRef = useRef('');
  const [seed, setSeed] = useState<{
    key: string;
    nonce: number;
    code: string;
    model: VisualModel;
    warnings: string[];
  } | null>(null);
  const seedNonce = useRef(0);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const defaultStylePreset = useSetting<string>('diagram.stylePreset');
  const showResolvedComments = useSetting<boolean>('diagram.showResolvedComments');
  const [renameTarget, setRenameTarget] = useState<DiagramItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DiagramItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameSubmitted, setRenameSubmitted] = useState(false);
  const renameErrors = renameSubmitted
    ? collectFormErrors([
        {
          fieldId: 'diagram-name',
          label: 'Name',
          message: renameValue.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const renderSeq = useRef(0);
  const svgHostRef = useRef<HTMLDivElement | null>(null);
  const mergedFor = useRef<string | null>(null);
  // Per-diagram save ownership (.agents/notes/requirements/async-ownership.md): one
  // revisioned queue + debounce timer per diagram key, so editing A
  // then B saves both and deleting a diagram tombstones its queue.
  const saveQueuesRef = useRef(new Map<string, RevisionedSaveQueue>());
  const saveTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const serverBaseRef = useRef(new Map<string, string>());
  const queueFor = useCallback((key: string): RevisionedSaveQueue => {
    let queue = saveQueuesRef.current.get(key);
    if (!queue) {
      queue = createRevisionedSaveQueue();
      saveQueuesRef.current.set(key, queue);
    }
    return queue;
  }, []);
  const diagramsRef = useRef(diagrams);
  diagramsRef.current = diagrams;
  const currentKeyRef = useRef(currentKey);
  currentKeyRef.current = currentKey;

  const persistLocal = useCallback((next: DiagramItem[], key: string | null) => {
    saveLocalDiagrams(next, key);
  }, []);

  const current = diagrams.find((diagram) => diagram.key === currentKey) ?? diagrams[0] ?? null;
  // Closed-diagram recents for the MRU switcher (UX §2).
  const currentDiagramKey = current?.key;
  const currentDiagramName = current?.name;
  useEffect(() => {
    if (currentDiagramKey && currentDiagramName) {
      recordRecentEntity({ kind: 'diagram', id: currentDiagramKey, label: currentDiagramName });
    }
  }, [currentDiagramKey, currentDiagramName]);
  const diagramRequest = host.useDiagramRequest();
  useEffect(() => {
    if (!diagramRequest) return;
    const target =
      diagramsRef.current.find((d) => d.key === diagramRequest.key) ??
      diagramsRef.current.find((d) => d.name === diagramRequest.name);
    if (target) {
      setCurrentKey(target.key);
      persistLocal(diagramsRef.current, target.key);
    }
  }, [diagramRequest, persistLocal]);

  // Load Monaco off the open path: after first paint, on idle. If the user
  // is already typing in the fallback textarea, hold the swap until blur so
  // focus/caret are not yanked away mid-edit.
  useEffect(() => {
    if (mode !== 'code' || CodeEditor) return;
    let cancelled = false;
    const load = () => {
      fireAndForget(
        'preload diagram code editor module',
        import('../DiagramCodeEditor').then((module) => {
          if (cancelled) return;
          if (editorFocusedRef.current) pendingEditorRef.current = module.DiagramCodeEditor;
          else setCodeEditor(() => module.DiagramCodeEditor);
        }),
      );
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(load, { timeout: 1000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }
    const timer = setTimeout(load, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, CodeEditor]);

  // React Flow visual editor: lazy chunk, loaded when visual mode is active
  // (skeleton canvas meanwhile, so panel open stays instant).
  useEffect(() => {
    if (mode !== 'visual' || VisualEditor) return;
    let cancelled = false;
    fireAndForget(
      'preload diagram visual editor module',
      import('../DiagramVisualEditor').then((module) => {
        if (!cancelled) setVisualEditor(() => module.DiagramVisualEditor);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [mode, VisualEditor]);

  // Keyset list (§22): the import dedupe below needs every
  // diagram, so walk all pages under the same query key.
  const serverList = useQuery({
    queryKey: diagramsApi.listQueryKey,
    queryFn: () => diagramsApi.list(),
    enabled: Boolean(session),
  });
  const createMutation = useMutation({ mutationFn: diagramsApi.create });
  const updateMutation = useMutation({ mutationFn: diagramsApi.update });
  const deleteMutation = useMutation({ mutationFn: diagramsApi.delete });

  // On sign-in: import local-only diagrams, then mirror the server list.
  // An Effect Event: the merge reads the latest diagrams/mutations via
  // refs and closures, but only session/server-list changes trigger it
  // (and the mergedFor guard makes it once per signed-in user).
  const mergeServerDiagrams = useEffectEvent(() => {
    if (!session || !serverList.data) return;
    if (mergedFor.current === session.user.id) return;
    mergedFor.current = session.user.id;
    fireAndForget(
      'merge server diagrams',
      (async () => {
        const server = serverList.data;
        const local = diagramsRef.current;
        const serverSignatures = new Set(server.map((d) => `${d.name}\n${d.code}`));
        const imported: DiagramItem[] = [];
        for (const item of local) {
          if (item.serverId !== null) continue;
          if (serverSignatures.has(`${item.name}\n${item.code}`)) continue;
          // Never import the untouched seeded sample or a blank untitled.
          if (isUntouchedSample(item) || isUntouchedBlank(item)) continue;
          try {
            const created = await createMutation.mutateAsync({ name: item.name, code: item.code });
            imported.push({
              key: item.key,
              serverId: created.id,
              name: created.name,
              code: created.code,
              updatedAt: created.updatedAt,
            });
          } catch {
            imported.push(item);
          }
        }
        for (const d of server) {
          const localItem = local.find((item) => item.serverId === d.id);
          if (localItem) {
            const base = advanceSaveBase(serverBaseRef.current.get(localItem.key), d.updatedAt);
            if (base) serverBaseRef.current.set(localItem.key, base);
          }
        }
        const serverItems: DiagramItem[] = server.map((d) => ({
          key: local.find((item) => item.serverId === d.id)?.key ?? newDiagramKey(),
          serverId: d.id,
          name: d.name,
          code: d.code,
          updatedAt: d.updatedAt,
        }));
        const merged = [...imported, ...serverItems].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        );
        // Keep whatever the user had open (blank untitled included); never
        // auto-open the first/sample diagram after merge.
        const currentLocal = local.find((item) => item.key === currentKeyRef.current);
        let next = merged.length > 0 ? merged : local;
        if (currentLocal && !next.some((item) => item.key === currentLocal.key)) {
          next = [currentLocal, ...next];
        }
        const nextCurrent =
          next.find((item) => item.key === currentKeyRef.current)?.key ??
          (() => {
            const blank = blankDiagram();
            next = [blank, ...next];
            return blank.key;
          })();
        setDiagrams(next);
        setCurrentKey(nextCurrent);
        persistLocal(next, nextCurrent);
        if (imported.length > 0) {
          toast.add({
            title: 'Diagrams synced',
            description: `${imported.length} local diagram(s) imported to your account.`,
          });
        }
        await queryClient.invalidateQueries({ queryKey: diagramsApi.listQueryKey });
      })(),
    );
  });
  useEffect(() => {
    void [session, serverList.data]; // trigger only: merge reads latest values
    mergeServerDiagrams();
  }, [session, serverList.data]);

  const syncToServer = useCallback(
    (item: DiagramItem) => {
      if (!session) {
        // Local-only is still a saved state the surface names.
        setSaveState((state) => nextSaveState(state, 'save-success'));
        return;
      }
      setSaveState((state) => nextSaveState(state, 'save-start'));
      recordVersion('diagram', item.key, item.name, { name: item.name, code: item.code });
      const queue = queueFor(item.key);
      queue.enqueue(async (revision) => {
        // Read the freshest copy at run time: edits queued behind an
        // in-flight save coalesce into this one, and a diagram deleted
        // meanwhile simply is not there to save.
        const latest = diagramsRef.current.find((d) => d.key === item.key);
        if (!latest) return;
        try {
          if (latest.serverId !== null) {
            const serverId = latest.serverId;
            // A 409 means the stored diagram moved past our base
            // (another tab/device, or our own earlier save): re-read
            // the current base and retry this edit against it
            // silently, like layout sync. Without this every later
            // autosave re-sent the same stale base — a 409 + toast
            // per edit, forever.
            let updated: { updatedAt: string };
            try {
              updated = await saveWithConflictRetry(
                (baseUpdatedAt) =>
                  updateMutation.mutateAsync({
                    id: serverId,
                    name: latest.name,
                    code: latest.code,
                    baseUpdatedAt,
                  }),
                async () => (await diagramsApi.get(serverId)).updatedAt,
                serverBaseRef.current.get(item.key),
              );
            } catch (error) {
              // Retries exhausted: adopt the server's current base
              // so the next edit does not 409 on the same stale base.
              const current = await diagramsApi.get(serverId).catch(() => null);
              if (current) {
                const adopted = advanceSaveBase(
                  serverBaseRef.current.get(item.key),
                  current.updatedAt,
                );
                if (adopted) serverBaseRef.current.set(item.key, adopted);
              }
              throw error;
            }
            if (queue.isCurrent(revision)) {
              const advanced = advanceSaveBase(
                serverBaseRef.current.get(item.key),
                updated.updatedAt,
              );
              if (advanced) serverBaseRef.current.set(item.key, advanced);
            }
          } else {
            const created = await createMutation.mutateAsync({
              name: latest.name,
              code: latest.code,
            });
            // Deleted while creating: the tombstone wins, no resurrection
            // in the local list (server row is removed by delete flow
            // when it knows the id; an orphan here is reconciled on
            // next sign-in merge).
            if (!queue.isCurrent(revision)) return;
            serverBaseRef.current.set(item.key, created.updatedAt);
            const next = diagramsRef.current.map((d) =>
              d.key === item.key ? { ...d, serverId: created.id } : d,
            );
            setDiagrams(next);
            persistLocal(next, currentKeyRef.current);
          }
          setSaveState((state) => nextSaveState(state, 'save-success'));
        } catch (error) {
          setSaveState((state) => nextSaveState(state, 'save-failure'));
          toast.add({
            title: 'Diagram saved locally only',
            description: error instanceof Error ? error.message : 'Server save failed',
          });
          throw error;
        }
      });
      void queue.flush().catch((error) => {
        reportCaughtError('flush diagram save queue', error);
        return undefined;
      });
    },
    [
      session,
      queueFor,
      diagramsApi,
      createMutation.mutateAsync,
      updateMutation.mutateAsync,
      persistLocal,
    ],
  );

  const updateCurrent = (patch: Partial<DiagramItem>) => {
    const currentItem = diagramsRef.current.find((d) => d.key === currentKeyRef.current);
    if (!currentItem) return;
    const updated = { ...currentItem, ...patch, updatedAt: new Date().toISOString() };
    const next = diagramsRef.current.map((d) => (d.key === currentItem.key ? updated : d));
    // Keep the ref current synchronously: a visual flush followed by a
    // model mutation (style preset, comment) in the same handler must
    // build on the flushed code, not the pre-render copy.
    diagramsRef.current = next;
    setDiagrams(next);
    persistLocal(next, currentItem.key);
    setSaveState((state) => nextSaveState(state, 'edit'));
    const timers = saveTimersRef.current;
    const existing = timers.get(currentItem.key);
    if (existing) clearTimeout(existing);
    timers.set(
      currentItem.key,
      setTimeout(() => syncToServer(updated), 800),
    );
  };

  const setMode = useCallback((next: 'visual' | 'code') => {
    setModeState(next);
    storeDiagramMode(next);
  }, []);

  const switchMode = (next: 'visual' | 'code') => {
    // Flush pending visual edits so generated code is current either way.
    visualFlushRef.current?.();
    setMode(next);
    if (next === 'visual') setNoticeDismissedKey(null);
  };

  // Visual edits regenerate the Mermaid source (autosaved like code edits).
  const onVisualModelChange = (model: VisualModel) => {
    const generated = generateMermaid(model);
    latestCodeRef.current = generated;
    setSeed((currentSeed) => (currentSeed ? { ...currentSeed, code: generated } : currentSeed));
    updateCurrent({ code: generated });
  };

  const createDiagram = (name: string, code: string) => {
    visualFlushRef.current?.();
    const item: DiagramItem = {
      key: newDiagramKey(),
      serverId: null,
      name,
      code,
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...diagramsRef.current];
    setDiagrams(next);
    setCurrentKey(item.key);
    persistLocal(next, item.key);
    syncToServer(item);
  };

  const createFromTemplate = (name: string, model: VisualModel, presetId: string) => {
    createDiagram(name, generateMermaid(applyDiagramStylePreset(model, presetId)));
    setMode('visual');
  };

  // Style presets and comments edit the current flowchart model and
  // regenerate its code, so they persist and sync like any other edit.
  const mutateCurrentModel = (mutate: (model: VisualModel) => VisualModel) => {
    visualFlushRef.current?.();
    const item = diagramsRef.current.find((d) => d.key === currentKeyRef.current);
    if (!item) return;
    const result = parseMermaid(item.code);
    if (result.kind !== 'flowchart') return;
    updateCurrent({ code: generateMermaid(mutate(result.model)) });
  };
  const applyStylePreset = (presetId: string) =>
    mutateCurrentModel((model) => applyDiagramStylePreset(model, presetId));
  const addComment = (text: string, nodeId: string | null) =>
    mutateCurrentModel((model) =>
      upsertDiagramComment(model, {
        id: `comment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        nodeId,
        author: session?.user?.name ?? session?.user?.email ?? '',
        text,
        createdAt: new Date().toISOString(),
        resolved: false,
      }),
    );
  const toggleCommentResolved = (comment: DiagramComment) =>
    mutateCurrentModel((model) =>
      upsertDiagramComment(model, { ...comment, resolved: !comment.resolved }),
    );
  const deleteComment = (commentId: string) =>
    mutateCurrentModel((model) => removeDiagramComment(model, commentId));

  const deleteDiagram = async (item: DiagramItem) => {
    // Tombstone first: pending save dropped, in-flight completion stale.
    queueFor(item.key).invalidate();
    const timer = saveTimersRef.current.get(item.key);
    if (timer) clearTimeout(timer);
    saveTimersRef.current.delete(item.key);
    serverBaseRef.current.delete(item.key);
    let next = diagramsRef.current.filter((d) => d.key !== item.key);
    if (next.length === 0) {
      // Never an empty placeholder: fall back to a blank untitled diagram.
      next = [blankDiagram()];
    }
    const nextCurrent =
      currentKeyRef.current === item.key ? (next[0]?.key ?? null) : currentKeyRef.current;
    setDiagrams(next);
    setCurrentKey(nextCurrent);
    persistLocal(next, nextCurrent);
    if (session && item.serverId !== null) {
      try {
        await deleteMutation.mutateAsync({ id: item.serverId });
      } catch (error) {
        toast.add({
          title: 'Delete failed on server',
          description: error instanceof Error ? error.message : undefined,
        });
      }
    }
  };

  // Live preview render: mermaid is dynamic-imported and rendering is
  // deferred to idle so opening the panel paints first (skeleton meanwhile).
  // First render skips the typing debounce; later edits debounce 400ms and
  // keep the last good SVG on error.
  const code = current?.code ?? '';
  useEffect(() => {
    latestCodeRef.current = code;
  }, [code]);
  const parsed = useMemo(() => parseMermaid(code), [code]);
  const isFlowchart = parsed.kind === 'flowchart';
  const effectiveMode = mode === 'visual' && isFlowchart ? 'visual' : 'code';

  // (Re)seed the visual editor when the diagram changes or the code was
  // edited outside it. Visual edits update seed.code to the generated code,
  // so they never trigger a reseed/remount loop.
  useEffect(() => {
    if (!current || parsed.kind !== 'flowchart') return;
    if (seed?.key === current.key && seed.code === code) return;
    seedNonce.current += 1;
    setSeed({
      key: current.key,
      nonce: seedNonce.current,
      code,
      model: parsed.model,
      warnings: parsed.warnings,
    });
  }, [current, parsed, code, seed]);

  const hasRenderedRef = useRef(false);
  const renderMermaidSvg = useCallback(
    async (source: string, idSuffix: string): Promise<string> => {
      void [themeVars]; // trigger only: themeVars re-applies theme from CSS vars
      return renderDiagramSvg(source, idSuffix, resolvedTheme);
    },
    [resolvedTheme, themeVars],
  );

  useEffect(() => {
    const seq = ++renderSeq.current;
    setRendering(true);
    let idleId: number | null = null;
    const render = () => {
      fireAndForget(
        'render diagram',
        (async () => {
          try {
            const rendered = await renderMermaidSvg(code, String(seq));
            if (renderSeq.current === seq) {
              hasRenderedRef.current = true;
              setSvg(rendered);
              setRenderError(null);
              setRendering(false);
            }
          } catch (error) {
            if (renderSeq.current === seq) {
              hasRenderedRef.current = true;
              setRenderError(error instanceof Error ? error.message : String(error));
              setRendering(false);
            }
          }
        })(),
      );
    };
    const timer = setTimeout(
      () => {
        if (typeof window.requestIdleCallback === 'function') {
          idleId = window.requestIdleCallback(render, { timeout: 500 });
        } else {
          render();
        }
      },
      hasRenderedRef.current ? 400 : 0,
    );
    return () => {
      clearTimeout(timer);
      if (idleId !== null) window.cancelIdleCallback(idleId);
    };
  }, [code, renderMermaidSvg]);
  const { exportSvg, exportPng, copyCode } = useDiagramExport({
    current,
    svg,
    visualFlushRef,
    latestCodeRef,
    renderMermaidSvg,
  });
  useFlowContributions({
    diagrams,
    current,
    saveState,
    setVersionHistoryOpen,
    effectiveMode,
    session,
    visualFlushRef,
    setCurrentKey,
    persistLocal,
    switchMode,
    setMode,
    createDiagram,
    deleteDiagram,
    setRenameTarget,
    setRenameValue,
    setDeleteTarget,
    setView,
    copyCode,
    exportSvg,
    exportPng,
    openTemplateGallery: () => setTemplateGalleryOpen(true),
    openComments: () => {
      visualFlushRef.current?.();
      setCommentsOpen(true);
    },
    commentCount: parsed.kind === 'flowchart' ? parseDiagramComments(parsed.model).length : 0,
    isFlowchart,
    defaultStylePreset,
    applyStylePreset,
  });
  const submitRename = () => {
    setRenameSubmitted(true);
    if (!renameTarget) return;
    if (!renameValue.trim()) {
      focusFormField('diagram-name');
      return;
    }
    const latest = diagramsRef.current.find((d) => d.key === renameTarget.key) ?? renameTarget;
    const updated = {
      ...latest,
      name: renameValue.trim(),
      updatedAt: new Date().toISOString(),
    };
    const next = diagramsRef.current.map((d) => (d.key === updated.key ? updated : d));
    setDiagrams(next);
    persistLocal(next, currentKeyRef.current);
    syncToServer(updated);
    setRenameSubmitted(false);
    setRenameTarget(null);
  };

  const showVisualNotice =
    mode === 'visual' &&
    parsed.kind === 'other' &&
    current !== null &&
    noticeDismissedKey !== current.key;

  // Mermaid renders with securityLevel 'strict' (labels sanitised);
  // parse its SVG as XML and insert the node with any active content
  // stripped, rather than injecting the markup string as HTML.
  useEffect(() => {
    void effectiveMode; // trigger only: preview host mounts on entering code mode
    const host = svgHostRef.current;
    if (!host || !svg) return;
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    if (root.tagName.toLowerCase() !== 'svg') {
      host.replaceChildren();
      return;
    }
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (element.tagName.toLowerCase() === 'script') element.remove();
      for (const attribute of [...element.attributes]) {
        const name = attribute.name.toLowerCase();
        if (
          name.startsWith('on') ||
          ((name === 'href' || name === 'xlink:href') &&
            attribute.value.trim().toLowerCase().startsWith('javascript:'))
        ) {
          element.removeAttribute(attribute.name);
        }
      }
    }
    host.replaceChildren(document.importNode(root, true));
  }, [svg, effectiveMode]);

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {effectiveMode === 'visual' ? (
        VisualEditor && seed && current && seed.key === current.key ? (
          <VisualEditor
            key={`${seed.key}:${seed.nonce}`}
            model={seed.model}
            warnings={seed.warnings}
            onModelChange={onVisualModelChange}
            registerFlush={(flush) => {
              visualFlushRef.current = flush;
            }}
            onOpenCode={() => switchMode('code')}
            documentKey={current.key}
            peerName={session?.user?.name ?? session?.user?.email ?? 'Editor'}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <DiagramLoading
              label={t('diagram.loadingVisualEditor', { defaultValue: 'Loading visual editor…' })}
            />
          </div>
        )
      ) : (
        <>
          {showVisualNotice && parsed.kind === 'other' && (
            <Alert className="m-2 mb-0">
              <AlertTitle>Visual editing is for flowcharts</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center gap-2">
                <span>
                  This diagram is a <code>{parsed.diagramType}</code>, which stays in code +
                  preview. Convert it to a <code>flowchart</code> to edit it visually — your code is
                  unchanged.
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setNoticeDismissedKey(current?.key ?? null);
                    setMode('code');
                  }}
                >
                  Keep editing code
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
            <ResizablePanel defaultSize={50} minSize={20}>
              <div className="flex h-full min-h-0 flex-col">
                {renderError ? (
                  <Alert variant="destructive" className="m-2 mb-0">
                    <AlertTitle>
                      {t('diagram.parseError', { defaultValue: 'Diagram parse error' })}
                    </AlertTitle>
                    <AlertDescription className="whitespace-pre-wrap">
                      {renderError}
                    </AlertDescription>
                  </Alert>
                ) : null}
                <div className="min-h-0 flex-1">
                  {CodeEditor ? (
                    <CodeEditor value={code} onChange={(value) => updateCurrent({ code: value })} />
                  ) : (
                    // Instantly editable while Monaco loads on idle (see above);
                    // same value/onChange, so the swap is seamless.
                    <textarea
                      aria-label="Diagram code"
                      className="h-full w-full resize-none bg-transparent p-3 font-mono text-sm leading-row outline-none"
                      value={code}
                      spellCheck={false}
                      onChange={(event) => updateCurrent({ code: event.target.value })}
                      onFocus={() => {
                        editorFocusedRef.current = true;
                      }}
                      onBlur={() => {
                        editorFocusedRef.current = false;
                        if (pendingEditorRef.current) {
                          const pending = pendingEditorRef.current;
                          pendingEditorRef.current = null;
                          setCodeEditor(() => pending);
                        }
                      }}
                    />
                  )}
                </div>
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={50} minSize={20}>
              <div className="relative h-full min-h-0 overflow-hidden bg-muted/20">
                <div
                  className="flex h-full cursor-grab items-center justify-center active:cursor-grabbing"
                  onWheel={(event) => {
                    const factor = event.deltaY < 0 ? 1.1 : 1 / 1.1;
                    setView((v) => ({ ...v, scale: Math.min(8, Math.max(0.1, v.scale * factor)) }));
                  }}
                  onPointerDown={(event) => {
                    dragRef.current = {
                      startX: event.clientX,
                      startY: event.clientY,
                      x: view.x,
                      y: view.y,
                    };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    const drag = dragRef.current;
                    if (!drag) return;
                    setView((v) => ({
                      ...v,
                      x: drag.x + event.clientX - drag.startX,
                      y: drag.y + event.clientY - drag.startY,
                    }));
                  }}
                  onPointerUp={() => {
                    dragRef.current = null;
                  }}
                >
                  {svg ? (
                    <div
                      ref={svgHostRef}
                      style={{
                        transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                      }}
                    />
                  ) : rendering || !renderError ? (
                    <DiagramLoading
                      label={t('diagram.rendering', { defaultValue: 'Rendering diagram…' })}
                    />
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t('diagram.fixCodeForPreview', {
                        defaultValue: 'Fix the diagram code to see a preview.',
                      })}
                    </p>
                  )}
                </div>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </>
      )}

      <DiagramTemplateGallery
        open={templateGalleryOpen}
        onOpenChange={setTemplateGalleryOpen}
        defaultPreset={defaultStylePreset}
        onCreate={createFromTemplate}
      />
      <DiagramCommentsDialog
        open={commentsOpen}
        onOpenChange={setCommentsOpen}
        comments={parsed.kind === 'flowchart' ? parseDiagramComments(parsed.model) : []}
        nodes={
          parsed.kind === 'flowchart'
            ? parsed.model.nodes.map((node) => ({ id: node.id, label: node.label }))
            : []
        }
        showResolvedDefault={showResolvedComments}
        onAdd={addComment}
        onToggleResolved={toggleCommentResolved}
        onDelete={deleteComment}
      />
      <VersionHistoryDialog
        open={versionHistoryOpen}
        onOpenChange={setVersionHistoryOpen}
        surface="diagram"
        id={current?.key ?? ''}
        onRestore={(entry) => {
          const payload = entry.payload as { name?: string; code?: string };
          if (typeof payload.code === 'string') {
            updateCurrent({ code: payload.code, ...(payload.name ? { name: payload.name } : {}) });
          }
        }}
      />
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete diagram?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Delete “{deleteTarget?.name}”? This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (deleteTarget) void deleteDiagram(deleteTarget);
                setDeleteTarget(null);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
            setRenameSubmitted(false);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename diagram</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <FormErrorSummary errors={renameErrors} />
            <Label htmlFor="diagram-name">
              Name
              <RequiredMark />
            </Label>
            <Input
              id="diagram-name"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              aria-required
              aria-invalid={renameErrors.length > 0 || undefined}
              aria-describedby={renameErrors.length > 0 ? 'diagram-name-error' : undefined}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  submitRename();
                }
              }}
            />
            {renameErrors[0] ? (
              <p id="diagram-name-error" className="text-xs text-destructive">
                {renameErrors[0].message}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setRenameTarget(null);
                setRenameSubmitted(false);
              }}
            >
              Cancel
            </Button>
            <Button id="diagram-rename-save" onClick={submitRename}>
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

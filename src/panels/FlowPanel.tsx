import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Code2, FilePlus2, ImageDown, Minus, Shapes, Trash2 } from 'lucide-react';
import { type ComponentType, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Download, Maximize, Plus, SquarePen, Workflow } from '@/components/AnimatedIcon';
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
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { writeClipboardText } from '@/lib/clipboard';
import {
  generateMermaid,
  parseMermaid,
  VISUAL_TEMPLATES,
  type VisualModel,
} from '@/lib/diagram-model';
import { DEFAULT_DIAGRAM_CODE, DEFAULT_DIAGRAM_NAME, MERMAID_TEMPLATES } from '@/lib/mermaid-lang';
import { useOmnibarContribution } from '@/lib/omnibar';
import { createRevisionedSaveQueue } from '@/lib/save-queue/create-revisioned-save-queue';
import type { RevisionedSaveQueue } from '@/lib/save-queue/save-queue-types';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { computedThemeVar, themeColorHex } from '@/lib/theme';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Diagram editor (user-visible title "Diagram"; panel id stays 'flow' for
 * saved-layout compat, syntax is Mermaid). Diagrams persist in localStorage
 * AND per-account in Postgres (`diagrams` table) when signed in; local-only
 * diagrams are imported to the account on sign-in.
 *
 * Perf: this shell must open instantly. Neither Monaco (`@/lib/monaco`
 * statically imports all of monaco-editor), the mermaid renderer, nor React
 * Flow (the visual editor) is in this chunk — all are dynamic-imported after
 * first paint (Monaco swaps in over an instantly-editable textarea; the
 * visual canvas and preview show skeletons meanwhile).
 *
 * Interactive-first: the visual editor is the default for flowcharts; code
 * view (Monaco + Mermaid preview) remains one toggle away and is the only
 * view for other diagram types. Sync lives in `@/lib/diagram-model`: visual
 * edits regenerate Mermaid code (layout in a `%% dockflow:visual` comment,
 * so it persists through the existing localStorage + Postgres `code`
 * column — the diagrams table has no JSON column and no migration was
 * added); code edits re-parse into the visual model on switching back.
 */

interface DiagramItem {
  key: string;
  serverId: number | null;
  name: string;
  code: string;
  updatedAt: string;
}

const LOCAL_KEY = 'dockflow-diagrams';

function newKey(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const BLANK_DIAGRAM_CODE = 'flowchart TD\n';

function blankDiagram(): DiagramItem {
  return {
    key: newKey(),
    serverId: null,
    name: 'Untitled diagram',
    code: BLANK_DIAGRAM_CODE,
    updatedAt: new Date().toISOString(),
  };
}

function isUntouchedSample(item: DiagramItem): boolean {
  return item.name === DEFAULT_DIAGRAM_NAME && item.code === DEFAULT_DIAGRAM_CODE;
}

function isUntouchedBlank(item: DiagramItem): boolean {
  return (
    item.serverId === null && item.name === 'Untitled diagram' && item.code === BLANK_DIAGRAM_CODE
  );
}

function loadLocal(): { diagrams: DiagramItem[]; currentKey: string | null } {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        diagrams?: DiagramItem[];
        currentKey?: string | null;
      };
      if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
        const diagrams = parsed.diagrams;
        const current = diagrams.find((d) => d.key === parsed.currentKey) ?? null;
        // Never auto-open the seeded sample (or first saved diagram): only a
        // diagram the user actually had open stays current. The sample stays
        // in the list untouched for them to pick explicitly.
        if (current && !isUntouchedSample(current)) {
          return { diagrams, currentKey: current.key };
        }
        const blank = diagrams.find(isUntouchedBlank) ?? blankDiagram();
        const next = diagrams.some((d) => d.key === blank.key) ? diagrams : [blank, ...diagrams];
        return { diagrams: next, currentKey: blank.key };
      }
    }
  } catch {
    // fall through to default
  }
  // No diagram opened yet: start on an empty untitled diagram, immediately
  // editable; edits autosave it as a new diagram (local + server).
  const item = blankDiagram();
  return { diagrams: [item], currentKey: item.key };
}

function saveLocal(diagrams: DiagramItem[], currentKey: string | null): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify({ diagrams, currentKey }));
  } catch {
    // storage blocked: server copy still persists when signed in
  }
}

type MermaidApi = typeof import('mermaid').default;
let mermaidPromise: Promise<MermaidApi> | null = null;
function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((module) => module.default);
  }
  return mermaidPromise;
}

/** Shared diagram-shaped loading state (visual editor + preview render). */
function DiagramLoading({ label }: { label: string }) {
  return (
    <div
      className="flex w-2/3 max-w-sm flex-col items-center gap-3"
      role="status"
      aria-label={label}
    >
      <Skeleton className="h-10 w-40" />
      <Skeleton className="h-6 w-px" />
      <div className="flex w-full justify-center gap-6">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-10 w-32" />
      </div>
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

export function FlowPanel() {
  const { t } = useTranslation();
  const resolvedTheme = useAppStore((state) => state.resolvedTheme);
  const themeVars = useSetting<unknown>('appearance.themeVars');
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const initial = useMemo(loadLocal, []);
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
  const [mode, setModeState] = useState<'visual' | 'code'>(() => {
    try {
      return localStorage.getItem('dockflow-diagram-mode') === 'code' ? 'code' : 'visual';
    } catch {
      return 'visual';
    }
  });
  const [noticeDismissedKey, setNoticeDismissedKey] = useState<string | null>(null);
  const [VisualEditor, setVisualEditor] = useState<ComponentType<{
    model: VisualModel;
    warnings: string[];
    onModelChange: (model: VisualModel) => void;
    registerFlush: (flush: (() => void) | null) => void;
    onOpenCode: () => void;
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
  const [renameTarget, setRenameTarget] = useState<DiagramItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DiagramItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const renderSeq = useRef(0);
  const mergedFor = useRef<string | null>(null);
  // Per-diagram save ownership (docs/plans/async-ownership.md): one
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

  const current = diagrams.find((diagram) => diagram.key === currentKey) ?? diagrams[0] ?? null;
  const diagramRequest = useAppStore((state) => state.diagramRequest);
  // biome-ignore lint/correctness/useExhaustiveDependencies: react to request nonce only
  useEffect(() => {
    if (!diagramRequest) return;
    const target =
      diagramsRef.current.find((d) => d.key === diagramRequest.key) ??
      diagramsRef.current.find((d) => d.name === diagramRequest.name);
    if (target) {
      setCurrentKey(target.key);
      persistLocal(diagramsRef.current, target.key);
    }
  }, [diagramRequest?.nonce]);

  // Load Monaco off the open path: after first paint, on idle. If the user
  // is already typing in the fallback textarea, hold the swap until blur so
  // focus/caret are not yanked away mid-edit.
  useEffect(() => {
    if (mode !== 'code' || CodeEditor) return;
    let cancelled = false;
    const load = () => {
      void import('./DiagramCodeEditor').then((module) => {
        if (cancelled) return;
        if (editorFocusedRef.current) pendingEditorRef.current = module.DiagramCodeEditor;
        else setCodeEditor(() => module.DiagramCodeEditor);
      });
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
    void import('./DiagramVisualEditor').then((module) => {
      if (!cancelled) setVisualEditor(() => module.DiagramVisualEditor);
    });
    return () => {
      cancelled = true;
    };
  }, [mode, VisualEditor]);

  const serverList = useQuery({
    ...trpc.diagrams.list.queryOptions(),
    enabled: Boolean(session),
  });
  const createMutation = useMutation(trpc.diagrams.create.mutationOptions());
  const updateMutation = useMutation(trpc.diagrams.update.mutationOptions());
  const deleteMutation = useMutation(trpc.diagrams.delete.mutationOptions());

  const persistLocal = useCallback((next: DiagramItem[], key: string | null) => {
    saveLocal(next, key);
  }, []);

  // On sign-in: import local-only diagrams, then mirror the server list.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once per signed-in user; refs hold latest diagrams/current
  useEffect(() => {
    if (!session || !serverList.data) return;
    if (mergedFor.current === session.user.id) return;
    mergedFor.current = session.user.id;
    void (async () => {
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
        if (localItem) serverBaseRef.current.set(localItem.key, d.updatedAt);
      }
      const serverItems: DiagramItem[] = server.map((d) => ({
        key: local.find((item) => item.serverId === d.id)?.key ?? newKey(),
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
      await queryClient.invalidateQueries({ queryKey: trpc.diagrams.list.queryKey() });
    })();
  }, [session, serverList.data]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: mutation object identities are not real dependencies
  const syncToServer = useCallback(
    (item: DiagramItem) => {
      if (!session) return;
      const queue = queueFor(item.key);
      queue.enqueue(async (revision) => {
        // Read the freshest copy at run time: edits queued behind an
        // in-flight save coalesce into this one, and a diagram deleted
        // meanwhile simply is not there to save.
        const latest = diagramsRef.current.find((d) => d.key === item.key);
        if (!latest) return;
        try {
          if (latest.serverId !== null) {
            const updated = await updateMutation.mutateAsync({
              id: latest.serverId,
              name: latest.name,
              code: latest.code,
              baseUpdatedAt: serverBaseRef.current.get(item.key),
            });
            if (queue.isCurrent(revision)) {
              serverBaseRef.current.set(item.key, updated.updatedAt);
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
        } catch (error) {
          toast.add({
            title: 'Diagram saved locally only',
            description: error instanceof Error ? error.message : 'Server save failed',
          });
          throw error;
        }
      });
      void queue.flush().catch(() => undefined);
    },
    [session, queueFor],
  );

  const updateCurrent = (patch: Partial<DiagramItem>) => {
    const currentItem = diagramsRef.current.find((d) => d.key === currentKeyRef.current);
    if (!currentItem) return;
    const updated = { ...currentItem, ...patch, updatedAt: new Date().toISOString() };
    const next = diagramsRef.current.map((d) => (d.key === currentItem.key ? updated : d));
    setDiagrams(next);
    persistLocal(next, currentItem.key);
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
    try {
      localStorage.setItem('dockflow-diagram-mode', next);
    } catch {
      // mode preference is best-effort
    }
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
      key: newKey(),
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVars re-applies theme from CSS vars
  const renderMermaidSvg = useCallback(
    async (source: string, idSuffix: string): Promise<string> => {
      const mermaid = await loadMermaid();
      const v = (name: string, fallback: string) =>
        fallback === 'transparent' && computedThemeVar(name) === 'transparent'
          ? 'transparent'
          : themeColorHex(name, fallback);
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'base',
        fontFamily: v('--font-sans', 'inherit'),
        themeVariables: {
          darkMode: resolvedTheme === 'dark',
          background: v('--mermaid-background', 'transparent'),
          primaryColor: v('--mermaid-primary', '#1f2020'),
          primaryTextColor: v('--mermaid-primary-text', '#cccccc'),
          primaryBorderColor: v('--mermaid-primary-border', '#9370db'),
          lineColor: v('--mermaid-line', '#d3d3d3'),
          secondaryColor: v('--mermaid-secondary', '#2a2a2a'),
          tertiaryColor: v('--mermaid-tertiary', '#1a1a1a'),
          noteBkgColor: v('--mermaid-note-background', '#fff5ad'),
          noteTextColor: v('--mermaid-note-text', '#333333'),
          errorBkgColor: v('--mermaid-error-background', '#552222'),
          errorTextColor: v('--mermaid-error-text', '#ffcccc'),
          fontFamily: v('--font-sans', 'inherit'),
        },
      });
      const { svg: rendered } = await mermaid.render(`dockflow-diagram-${idSuffix}`, source);
      return rendered;
    },
    [resolvedTheme, themeVars],
  );

  useEffect(() => {
    const seq = ++renderSeq.current;
    setRendering(true);
    let idleId: number | null = null;
    const render = () => {
      void (async () => {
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
      })();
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

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Export renders fresh from the current code (flushing pending visual
  // edits first) instead of reusing a possibly stale preview SVG.
  const freshSvg = async (): Promise<string | null> => {
    visualFlushRef.current?.();
    try {
      return await renderMermaidSvg(latestCodeRef.current, `export-${Date.now()}`);
    } catch {
      return svg || null;
    }
  };

  const exportSvg = async () => {
    if (!current) return;
    const fresh = await freshSvg();
    if (!fresh) return;
    download(new Blob([fresh], { type: 'image/svg+xml' }), `${current.name}.svg`);
  };

  const exportPng = async () => {
    if (!current) return;
    const fresh = await freshSvg();
    if (!fresh) return;
    const url = URL.createObjectURL(new Blob([fresh], { type: 'image/svg+xml' }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth * 2;
      canvas.height = image.naturalHeight * 2;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = themeColorHex('--background', '#111113');
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) download(blob, `${current.name}.png`);
        else toast.add({ title: 'PNG export failed' });
      }, 'image/png');
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      toast.add({ title: 'PNG export failed', description: 'Could not rasterise the SVG.' });
    };
    image.src = url;
  };

  const copyCode = () => {
    if (!current) return;
    visualFlushRef.current?.();
    void writeClipboardText(latestCodeRef.current || current.code, { source: 'Diagram code' });
    toast.add({ title: 'Code copied' });
  };

  // Omnibar: diagram search; selecting opens the diagram.
  const openDiagram = (key: string) => {
    visualFlushRef.current?.();
    setCurrentKey(key);
    persistLocal(diagrams, key);
  };
  useOmnibarContribution('flow', {
    placeholder: t('omnibar.flowPlaceholder', { defaultValue: 'Search diagrams…' }),
    modeLabel: t('diagram'),
    icon: Workflow,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No diagrams match' }),
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      return diagrams
        .filter(
          (diagram) =>
            !needle ||
            diagram.name.toLowerCase().includes(needle) ||
            diagram.code.toLowerCase().includes(needle),
        )
        .slice(0, 12)
        .map((diagram) => ({
          id: `diagram:${diagram.key}`,
          label: diagram.name,
          description: diagram.key === current?.key ? 'Open now' : undefined,
          icon: Workflow,
          group: t('diagrams'),
          onSelect: () => openDiagram(diagram.key),
        }));
    },
    onSubmit: (value) => {
      const needle = value.trim().toLowerCase();
      const match = diagrams.find((diagram) => diagram.name.toLowerCase().includes(needle));
      if (match) openDiagram(match.key);
    },
  });

  // No library pane / in-panel tools: everything registers in the toolbar.
  useToolbarContributions('flow', {
    menus: {
      panel: {
        label: t('diagram'),
        items: [
          {
            id: 'diagram.mode-visual',
            label: 'Visual editor',
            icon: Shapes,
            checked: effectiveMode === 'visual',
            onSelect: () => switchMode('visual'),
          },
          {
            id: 'diagram.mode-code',
            label: 'Code editor',
            icon: Code2,
            checked: effectiveMode === 'code',
            onSelect: () => switchMode('code'),
          },
          {
            id: 'mermaid.diagrams',
            separatorBefore: true,
            label: 'Diagrams',
            submenu:
              diagrams.length > 0
                ? diagrams.map((diagram) => ({
                    id: `mermaid.diagram.${diagram.key}`,
                    label: diagram.name,
                    checked: diagram.key === current?.key,
                    onSelect: () => {
                      visualFlushRef.current?.();
                      setCurrentKey(diagram.key);
                      persistLocal(diagrams, diagram.key);
                    },
                  }))
                : [{ id: 'mermaid.diagrams.empty', label: 'No diagrams', disabled: true }],
          },
          {
            id: 'mermaid.new',
            label: 'New diagram',
            icon: FilePlus2,
            submenu: [
              {
                id: 'mermaid.new.blank',
                label: 'Blank flowchart',
                onSelect: () => {
                  createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE);
                  setMode('visual');
                },
              },
              ...VISUAL_TEMPLATES.filter((template) => template.model.nodes.length > 0).map(
                (template) => ({
                  id: `diagram.template.${template.name}`,
                  label: `${template.name} (visual)`,
                  onSelect: () => {
                    createDiagram(template.name, generateMermaid(template.model));
                    setMode('visual');
                  },
                }),
              ),
              ...MERMAID_TEMPLATES.map((template) => ({
                id: `mermaid.template.${template.name}`,
                label: template.name,
                onSelect: () => createDiagram(template.name, template.code),
              })),
            ],
          },
          {
            id: 'mermaid.duplicate',
            label: 'Duplicate diagram',
            icon: Copy,
            disabled: !current,
            onSelect: () => current && createDiagram(`${current.name} copy`, current.code),
          },
          {
            id: 'mermaid.rename',
            label: 'Rename diagram…',
            icon: SquarePen,
            disabled: !current,
            onSelect: () => {
              if (!current) return;
              setRenameTarget(current);
              setRenameValue(current.name);
            },
          },
          {
            id: 'mermaid.delete',
            label: 'Delete diagram',
            icon: Trash2,
            destructive: true,
            disabled: !current,
            onSelect: () => {
              if (!current) return;
              if (confirmDestructiveEnabled()) setDeleteTarget(current);
              else void deleteDiagram(current);
            },
          },
          {
            id: 'mermaid.copy-code',
            label: 'Copy diagram code',
            icon: Copy,
            disabled: !current,
            separatorBefore: true,
            onSelect: copyCode,
          },
          {
            id: 'mermaid.export-svg',
            label: 'Export as SVG',
            icon: Download,
            disabled: !current,
            onSelect: () => void exportSvg(),
          },
          {
            id: 'mermaid.export-png',
            label: 'Export as PNG',
            icon: ImageDown,
            disabled: !current,
            onSelect: () => void exportPng(),
          },
          {
            id: 'mermaid.zoom-in',
            label: 'Zoom in',
            icon: Plus,
            separatorBefore: true,
            onSelect: () => setView((v) => ({ ...v, scale: Math.min(8, v.scale * 1.2) })),
          },
          {
            id: 'mermaid.zoom-out',
            label: 'Zoom out',
            icon: Minus,
            onSelect: () => setView((v) => ({ ...v, scale: Math.max(0.1, v.scale / 1.2) })),
          },
          {
            id: 'mermaid.zoom-fit',
            label: 'Fit / reset view',
            icon: Maximize,
            onSelect: () => setView({ x: 0, y: 0, scale: 1 }),
          },
        ],
      },
    },
    actions: [
      {
        id: 'diagram.mode-toggle',
        label: effectiveMode === 'visual' ? 'Edit code' : 'Visual editor',
        icon: effectiveMode === 'visual' ? Code2 : Shapes,
        onSelect: () => switchMode(effectiveMode === 'visual' ? 'code' : 'visual'),
      },
      {
        id: 'mermaid.new.blank',
        label: 'New diagram',
        icon: FilePlus2,
        onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
      },
      {
        id: 'mermaid.export-svg',
        label: 'Export as SVG',
        icon: Download,
        disabled: !current,
        onSelect: () => void exportSvg(),
      },
      {
        id: 'mermaid.export-png',
        label: 'Export as PNG',
        icon: ImageDown,
        disabled: !current,
        onSelect: () => void exportPng(),
      },
    ],
    context: [
      {
        id: 'mermaid.new.blank',
        label: 'New diagram',
        icon: FilePlus2,
        onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
      },
      {
        id: 'mermaid.export-svg',
        label: 'Export as SVG',
        icon: Download,
        disabled: !current,
        onSelect: () => void exportSvg(),
      },
      {
        id: 'mermaid.copy-code',
        label: 'Copy diagram code',
        icon: Copy,
        disabled: !current,
        onSelect: copyCode,
      },
    ],
    status: [
      {
        id: 'mermaid.current',
        label: current
          ? `${current.name} · ${effectiveMode} · ${session ? 'synced' : 'browser only'}`
          : 'No diagram',
      },
    ],
  });

  const showVisualNotice =
    mode === 'visual' &&
    parsed.kind === 'other' &&
    current !== null &&
    noticeDismissedKey !== current.key;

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
                      className="h-full w-full resize-none bg-transparent p-3 font-mono text-[13px] leading-5 outline-none"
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
                      style={{
                        transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
                      }}
                      // biome-ignore lint/security/noDangerouslySetInnerHtml: mermaid SVG output, securityLevel 'strict' sanitises labels
                      dangerouslySetInnerHTML={{ __html: svg }}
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

      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename diagram</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="diagram-name">Name</Label>
            <Input
              id="diagram-name"
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  document.getElementById('diagram-rename-save')?.click();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              id="diagram-rename-save"
              disabled={!renameValue.trim()}
              onClick={() => {
                if (!renameTarget) return;
                const latest =
                  diagramsRef.current.find((d) => d.key === renameTarget.key) ?? renameTarget;
                const updated = {
                  ...latest,
                  name: renameValue.trim(),
                  updatedAt: new Date().toISOString(),
                };
                const next = diagramsRef.current.map((d) => (d.key === updated.key ? updated : d));
                setDiagrams(next);
                persistLocal(next, currentKeyRef.current);
                syncToServer(updated);
                setRenameTarget(null);
              }}
            >
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

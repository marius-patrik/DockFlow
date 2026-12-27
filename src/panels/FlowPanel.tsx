import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FilePlus2, ImageDown, Minus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  DEFAULT_DIAGRAM_CODE,
  DEFAULT_DIAGRAM_NAME,
  MERMAID_TEMPLATES,
  registerMermaidLanguage,
} from '@/lib/mermaid-lang';
import { useMonacoTheme } from '@/lib/monaco';
import { useOmnibarContribution } from '@/lib/omnibar';
import { confirmDestructiveEnabled, useSetting } from '@/lib/settings';
import { computedThemeVar, themeColorHex } from '@/lib/theme';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Mermaid editor (panel id stays 'flow'). Diagrams persist in localStorage
 * AND per-account in Postgres (`diagrams` table) when signed in; local-only
 * diagrams are imported to the account on sign-in.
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

export function FlowPanel() {
  const { t } = useTranslation();
  const monacoTheme = useMonacoTheme();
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
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<DiagramItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DiagramItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number } | null>(null);
  const renderSeq = useRef(0);
  const mergedFor = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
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
    async (item: DiagramItem) => {
      if (!session) return;
      try {
        if (item.serverId !== null) {
          await updateMutation.mutateAsync({ id: item.serverId, name: item.name, code: item.code });
        } else {
          const created = await createMutation.mutateAsync({ name: item.name, code: item.code });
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
      }
    },
    [session],
  );

  const updateCurrent = (patch: Partial<DiagramItem>) => {
    if (!current) return;
    const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
    const next = diagrams.map((d) => (d.key === current.key ? updated : d));
    setDiagrams(next);
    persistLocal(next, currentKey);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void syncToServer(updated), 800);
  };

  const createDiagram = (name: string, code: string) => {
    const item: DiagramItem = {
      key: newKey(),
      serverId: null,
      name,
      code,
      updatedAt: new Date().toISOString(),
    };
    const next = [item, ...diagrams];
    setDiagrams(next);
    setCurrentKey(item.key);
    persistLocal(next, item.key);
    void syncToServer(item);
  };

  const deleteDiagram = async (item: DiagramItem) => {
    let next = diagrams.filter((d) => d.key !== item.key);
    if (next.length === 0) {
      // Never an empty placeholder: fall back to a blank untitled diagram.
      next = [blankDiagram()];
    }
    const nextCurrent = currentKey === item.key ? (next[0]?.key ?? null) : currentKey;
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

  // Live preview render (debounced, keeps last good SVG on error).
  const code = current?.code ?? '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: themeVars re-applies theme from CSS vars
  useEffect(() => {
    const seq = ++renderSeq.current;
    const timer = setTimeout(() => {
      void (async () => {
        try {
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
          const { svg: rendered } = await mermaid.render(`dockflow-mermaid-${seq}`, code);
          if (renderSeq.current === seq) {
            setSvg(rendered);
            setRenderError(null);
          }
        } catch (error) {
          if (renderSeq.current === seq) {
            setRenderError(error instanceof Error ? error.message : String(error));
          }
        }
      })();
    }, 400);
    return () => clearTimeout(timer);
  }, [code, resolvedTheme, themeVars]);

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportSvg = () => {
    if (!svg || !current) return;
    download(new Blob([svg], { type: 'image/svg+xml' }), `${current.name}.svg`);
  };

  const exportPng = () => {
    if (!svg || !current) return;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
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
    void navigator.clipboard.writeText(current.code);
    toast.add({ title: 'Code copied' });
  };

  // Omnibar: diagram search; selecting opens the diagram.
  const openDiagram = (key: string) => {
    setCurrentKey(key);
    persistLocal(diagrams, key);
  };
  useOmnibarContribution('flow', {
    placeholder: t('omnibar.flowPlaceholder', { defaultValue: 'Search diagrams…' }),
    modeLabel: t('mermaid'),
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
        label: 'Mermaid',
        items: [
          {
            id: 'mermaid.diagrams',
            label: 'Diagrams',
            submenu:
              diagrams.length > 0
                ? diagrams.map((diagram) => ({
                    id: `mermaid.diagram.${diagram.key}`,
                    label: diagram.name,
                    checked: diagram.key === current?.key,
                    onSelect: () => {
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
                onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
              },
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
            disabled: !svg,
            onSelect: exportSvg,
          },
          {
            id: 'mermaid.export-png',
            label: 'Export as PNG',
            icon: ImageDown,
            disabled: !svg,
            onSelect: exportPng,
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
        id: 'mermaid.new.blank',
        label: 'New diagram',
        icon: FilePlus2,
        onSelect: () => createDiagram('Untitled diagram', BLANK_DIAGRAM_CODE),
      },
      {
        id: 'mermaid.export-svg',
        label: 'Export as SVG',
        icon: Download,
        disabled: !svg,
        onSelect: exportSvg,
      },
      {
        id: 'mermaid.export-png',
        label: 'Export as PNG',
        icon: ImageDown,
        disabled: !svg,
        onSelect: exportPng,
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
        disabled: !svg,
        onSelect: exportSvg,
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
        label: current ? `${current.name} · ${session ? 'synced' : 'browser only'}` : 'No diagram',
      },
    ],
  });

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel defaultSize={50} minSize={20}>
          <div className="flex h-full min-h-0 flex-col">
            {renderError ? (
              <Alert variant="destructive" className="m-2 mb-0">
                <AlertTitle>Mermaid parse error</AlertTitle>
                <AlertDescription className="whitespace-pre-wrap">{renderError}</AlertDescription>
              </Alert>
            ) : null}
            <div className="min-h-0 flex-1">
              <Editor
                language="mermaid"
                theme={monacoTheme}
                value={code}
                beforeMount={registerMermaidLanguage}
                onChange={(value) => updateCurrent({ code: value ?? '' })}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  wordWrap: 'on',
                  scrollBeyondLastLine: false,
                }}
              />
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
              ) : (
                <p className="text-sm text-muted-foreground">Rendering…</p>
              )}
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>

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
                const updated = {
                  ...renameTarget,
                  name: renameValue.trim(),
                  updatedAt: new Date().toISOString(),
                };
                const next = diagrams.map((d) => (d.key === updated.key ? updated : d));
                setDiagrams(next);
                persistLocal(next, currentKey);
                void syncToServer(updated);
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

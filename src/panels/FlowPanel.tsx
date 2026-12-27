import Editor from '@monaco-editor/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  Download,
  FilePlus2,
  ImageDown,
  Maximize,
  Minus,
  PanelLeft,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import '@/lib/monaco';
import {
  DEFAULT_DIAGRAM_CODE,
  DEFAULT_DIAGRAM_NAME,
  MERMAID_TEMPLATES,
  registerMermaidLanguage,
} from '@/lib/mermaid-lang';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';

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

function loadLocal(): { diagrams: DiagramItem[]; currentKey: string | null } {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        diagrams?: DiagramItem[];
        currentKey?: string | null;
      };
      if (Array.isArray(parsed.diagrams) && parsed.diagrams.length > 0) {
        return { diagrams: parsed.diagrams, currentKey: parsed.currentKey ?? null };
      }
    }
  } catch {
    // fall through to default
  }
  const item: DiagramItem = {
    key: newKey(),
    serverId: null,
    name: DEFAULT_DIAGRAM_NAME,
    code: DEFAULT_DIAGRAM_CODE,
    updatedAt: new Date().toISOString(),
  };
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
    mermaidPromise = import('mermaid').then((module) => {
      const mermaid = module.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'dark',
        fontFamily: 'inherit',
      });
      return mermaid;
    });
  }
  return mermaidPromise;
}

export function FlowPanel() {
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
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [renameTarget, setRenameTarget] = useState<DiagramItem | null>(null);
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
        // Skip importing the untouched default when the account already has diagrams.
        if (
          server.length > 0 &&
          item.name === DEFAULT_DIAGRAM_NAME &&
          item.code === DEFAULT_DIAGRAM_CODE
        ) {
          continue;
        }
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
      const next = merged.length > 0 ? merged : local;
      const nextCurrent =
        next.find((item) => item.key === currentKeyRef.current)?.key ?? next[0]?.key ?? null;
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
    const next = diagrams.filter((d) => d.key !== item.key);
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
  useEffect(() => {
    const seq = ++renderSeq.current;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const mermaid = await loadMermaid();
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
  }, [code]);

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const actionsRef = useRef({
    create: () => {},
    exportSvg: () => {},
    exportPng: () => {},
    copyCode: () => {},
  });
  useEffect(() => {
    const onNew = () => actionsRef.current.create();
    const onSvg = () => actionsRef.current.exportSvg();
    const onPng = () => actionsRef.current.exportPng();
    const onCopy = () => actionsRef.current.copyCode();
    const onLibrary = () => setLibraryOpen((open) => !open);
    window.addEventListener('dockflow:mermaid-new', onNew);
    window.addEventListener('dockflow:mermaid-export-svg', onSvg);
    window.addEventListener('dockflow:mermaid-export-png', onPng);
    window.addEventListener('dockflow:mermaid-copy-code', onCopy);
    window.addEventListener('dockflow:mermaid-toggle-library', onLibrary);
    return () => {
      window.removeEventListener('dockflow:mermaid-new', onNew);
      window.removeEventListener('dockflow:mermaid-export-svg', onSvg);
      window.removeEventListener('dockflow:mermaid-export-png', onPng);
      window.removeEventListener('dockflow:mermaid-copy-code', onCopy);
      window.removeEventListener('dockflow:mermaid-toggle-library', onLibrary);
    };
  }, []);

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
      context.fillStyle = '#111113';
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

  actionsRef.current = {
    create: () => createDiagram('Untitled diagram', MERMAID_TEMPLATES[0].code),
    exportSvg,
    exportPng,
    copyCode: () => {
      if (!current) return;
      void navigator.clipboard.writeText(current.code);
      toast.add({ title: 'Code copied' });
    },
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {!libraryOpen ? (
        <Button
          variant="outline"
          size="icon"
          className="absolute top-2 left-2 z-10 size-7"
          title="Show diagram library"
          onClick={() => setLibraryOpen(true)}
        >
          <PanelLeft className="size-3.5" />
        </Button>
      ) : null}
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        {libraryOpen ? (
          <>
            <ResizablePanel defaultSize={18} minSize={12}>
              <ScrollArea className="h-full">
                <div className="space-y-2 p-2">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      title="Hide diagram library"
                      onClick={() => setLibraryOpen(false)}
                    >
                      <PanelLeft className="size-3.5" />
                    </Button>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {current?.name ?? 'No diagram'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
                        <FilePlus2 /> New
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            createDiagram('Untitled diagram', MERMAID_TEMPLATES[0].code)
                          }
                        >
                          Blank flowchart
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel>Templates</DropdownMenuLabel>
                        {MERMAID_TEMPLATES.map((template) => (
                          <DropdownMenuItem
                            key={template.name}
                            onClick={() => createDiagram(template.name, template.code)}
                          >
                            {template.name}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!current}
                      onClick={() => actionsRef.current.copyCode()}
                    >
                      <Copy /> Copy
                    </Button>
                    <Button variant="ghost" size="sm" disabled={!svg} onClick={exportSvg}>
                      <Download /> SVG
                    </Button>
                    <Button variant="ghost" size="sm" disabled={!svg} onClick={exportPng}>
                      <ImageDown /> PNG
                    </Button>
                  </div>
                  {session ? (
                    <Badge variant="outline">Synced to account + browser</Badge>
                  ) : (
                    <Badge variant="secondary">Browser only — sign in to sync</Badge>
                  )}
                </div>
                <div className="space-y-1 p-2 pt-0">
                  {diagrams.map((diagram) => (
                    <div
                      key={diagram.key}
                      className={cn(
                        'group flex items-center gap-1 rounded-md px-2 py-1.5 text-sm',
                        diagram.key === current?.key
                          ? 'bg-accent text-accent-foreground'
                          : 'hover:bg-muted',
                      )}
                    >
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate text-left"
                        onClick={() => {
                          setCurrentKey(diagram.key);
                          persistLocal(diagrams, diagram.key);
                        }}
                      >
                        {diagram.name}
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 opacity-0 group-hover:opacity-100"
                        title="Duplicate"
                        onClick={() => createDiagram(`${diagram.name} copy`, diagram.code)}
                      >
                        <Copy className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 opacity-0 group-hover:opacity-100"
                        title="Rename"
                        onClick={() => {
                          setRenameTarget(diagram);
                          setRenameValue(diagram.name);
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 opacity-0 group-hover:opacity-100"
                        title="Delete"
                        onClick={() => void deleteDiagram(diagram)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                  {diagrams.length === 0 ? (
                    <p className="p-2 text-sm text-muted-foreground">
                      No diagrams yet — create one from New.
                    </p>
                  ) : null}
                </div>
              </ScrollArea>
            </ResizablePanel>
            <ResizableHandle withHandle />
          </>
        ) : null}

        <ResizablePanel defaultSize={41} minSize={20}>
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
                theme="vs-dark"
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
        <ResizablePanel defaultSize={41} minSize={20}>
          <div className="relative h-full min-h-0 overflow-hidden bg-muted/20">
            <div className="absolute top-2 right-2 z-10 flex gap-1">
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                title="Zoom out"
                onClick={() => setView((v) => ({ ...v, scale: Math.max(0.1, v.scale / 1.2) }))}
              >
                <Minus className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                title="Zoom in"
                onClick={() => setView((v) => ({ ...v, scale: Math.min(8, v.scale * 1.2) }))}
              >
                <Plus className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                className="size-7"
                title="Fit / reset view"
                onClick={() => setView({ x: 0, y: 0, scale: 1 })}
              >
                <Maximize className="size-3.5" />
              </Button>
            </div>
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

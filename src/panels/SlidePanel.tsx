import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bold,
  Circle,
  Copy,
  Download,
  ImagePlus,
  Italic,
  Play,
  Plus,
  Presentation,
  Save,
  Square,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorPicker } from '@/components/ColorPicker';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { useOmnibarContribution } from '@/lib/omnibar';
import {
  blankDeck,
  blankSlide,
  newSlideId,
  type SlideDeck,
  type SlideShape,
} from '@/lib/slide-model';
import { useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
import { useTRPC } from '@/lib/trpc';

const LOCAL_KEY = 'dockflow-slide-deck';

function loadLocal(): SlideDeck {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw) as SlideDeck;
  } catch {
    /* fresh deck */
  }
  return blankDeck();
}

export function SlidePanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, isPending } = useSession();
  const [deck, setDeck] = useState<SlideDeck>(loadLocal);
  const [deckId, setDeckId] = useState<number | null>(null);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | undefined>();
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    orig: SlideShape;
  } | null>(null);

  const list = useQuery({
    ...trpc.presentations.list.queryOptions(),
    enabled: Boolean(session),
  });
  const create = useMutation(trpc.presentations.create.mutationOptions());
  const update = useMutation(trpc.presentations.update.mutationOptions());
  const exportPptx = useMutation(trpc.presentations.exportPptx.mutationOptions());
  const importPptx = useMutation(trpc.presentations.importPptx.mutationOptions());

  const slide = deck.slides[Math.min(slideIndex, deck.slides.length - 1)];
  const selected = slide.shapes.find((s) => s.id === selectedId) ?? null;

  const mutate = useCallback((next: SlideDeck) => {
    setDeck(next);
    setDirty(true);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  }, []);
  const mutateSlide = useCallback(
    (fn: (s: SlideDeck['slides'][number]) => SlideDeck['slides'][number]) => {
      setDeck((prev) => {
        const next = { ...prev, slides: prev.slides.map((s, i) => (i === slideIndex ? fn(s) : s)) };
        localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
        return next;
      });
      setDirty(true);
    },
    [slideIndex],
  );
  const mutateShape = useCallback(
    (id: string, patch: Partial<SlideShape>) => {
      mutateSlide((s) => ({
        ...s,
        shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, ...patch } : sh)),
      }));
    },
    [mutateSlide],
  );

  const save = useCallback(async () => {
    if (!session) return;
    try {
      const saved = deckId
        ? await update.mutateAsync({ id: deckId, name: deck.title, deck, baseUpdatedAt })
        : await create.mutateAsync({ name: deck.title, deck });
      setDeckId(saved.id);
      setBaseUpdatedAt(saved.updatedAt);
      setDirty(false);
      void queryClient.invalidateQueries({ queryKey: trpc.presentations.list.queryKey() });
      toast.add({ title: t('slide.saved', { defaultValue: 'Presentation saved' }) });
    } catch (error) {
      toast.add({ title: 'Save failed', description: String(error) });
    }
  }, [session, deckId, deck, baseUpdatedAt, create, update, queryClient, trpc, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
      if (presenting && (e.key === 'ArrowRight' || e.key === ' ')) {
        setSlideIndex((i) => Math.min(deck.slides.length - 1, i + 1));
      }
      if (presenting && e.key === 'ArrowLeft') setSlideIndex((i) => Math.max(0, i - 1));
      if (presenting && e.key === 'Escape') setPresenting(false);
      if (
        !editingId &&
        selectedId &&
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        mutateSlide((s) => ({ ...s, shapes: s.shapes.filter((sh) => sh.id !== selectedId) }));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, presenting, deck.slides.length, editingId, selectedId, mutateSlide]);

  const addShape = (kind: SlideShape['kind']) => {
    const shape: SlideShape = {
      id: newSlideId(),
      kind,
      x: 4.5,
      y: 2.8,
      w: kind === 'text' ? 4.5 : 2.5,
      h: kind === 'text' ? 0.8 : 1.6,
      rotation: 0,
      text: kind === 'text' ? 'Text' : '',
      fontSize: 28,
      bold: false,
      italic: false,
      color: '#111111',
      fill: kind === 'text' ? 'transparent' : '#2563eb',
      lineColor: 'transparent',
      align: 'left',
    };
    mutateSlide((s) => ({ ...s, shapes: [...s.shapes, shape] }));
    setSelectedId(shape.id);
  };

  const doExport = async () => {
    const result = await exportPptx.mutateAsync({ deck });
    const bytes = Uint8Array.from(atob(result.dataBase64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(
      new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = async (file: File) => {
    const buffer = await file.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const result = await importPptx.mutateAsync({
      filename: file.name,
      dataBase64: btoa(binary),
      save: true,
    });
    mutate(result.deck);
    setDeckId(result.presentation?.id ?? null);
    setBaseUpdatedAt(result.presentation?.updatedAt);
    setSlideIndex(0);
    setDirty(false);
    toast.add({ title: `Imported ${result.deck.slides.length} slides` });
  };

  const openDeck = async (id: number) => {
    const row = await queryClient.fetchQuery(trpc.presentations.get.queryOptions({ id }));
    mutate(row.deck);
    setDeckId(row.id);
    setBaseUpdatedAt(row.updatedAt);
    setSlideIndex(0);
    setDirty(false);
  };

  useOmnibarContribution('slide', {
    placeholder: t('slide.search', { defaultValue: 'Search presentations…' }),
    modeLabel: t('slide.title', { defaultValue: 'Slide' }),
    icon: Presentation,
    suggestions: (query) =>
      (list.data ?? [])
        .filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 12)
        .map((d) => ({
          id: `presentation:${d.id}`,
          label: d.name,
          icon: Presentation,
          onSelect: () => void openDeck(d.id),
        })),
  });

  useToolbarFocus(
    selected
      ? {
          panelId: 'slide',
          key: selected.id,
          type: 'slide-shape',
          label: selected.kind,
          actions: [
            {
              id: 'slide.shape.bold',
              label: 'Bold',
              icon: Bold,
              checked: selected.bold,
              onSelect: () => mutateShape(selected.id, { bold: !selected.bold }),
            },
            {
              id: 'slide.shape.italic',
              label: 'Italic',
              icon: Italic,
              checked: selected.italic,
              onSelect: () => mutateShape(selected.id, { italic: !selected.italic }),
            },
            {
              id: 'slide.shape.duplicate',
              label: 'Duplicate shape',
              icon: Copy,
              onSelect: () => {
                const copy = {
                  ...selected,
                  id: newSlideId(),
                  x: selected.x + 0.3,
                  y: selected.y + 0.3,
                };
                mutateSlide((s) => ({ ...s, shapes: [...s.shapes, copy] }));
                setSelectedId(copy.id);
              },
            },
            {
              id: 'slide.shape.delete',
              label: 'Delete shape',
              icon: Trash2,
              destructive: true,
              onSelect: () => {
                mutateSlide((s) => ({
                  ...s,
                  shapes: s.shapes.filter((sh) => sh.id !== selected.id),
                }));
                setSelectedId(null);
              },
            },
          ],
        }
      : null,
  );

  useToolbarContributions('slide', {
    menus: {
      file: [
        {
          id: 'slide.new',
          label: 'New presentation',
          icon: Plus,
          onSelect: () => {
            mutate(blankDeck());
            setDeckId(null);
            setSlideIndex(0);
          },
        },
        {
          id: 'slide.import',
          label: 'Import .pptx…',
          icon: Upload,
          onSelect: () => fileRef.current?.click(),
        },
        {
          id: 'slide.export',
          label: 'Export .pptx',
          icon: Download,
          onSelect: () => void doExport(),
        },
        {
          id: 'file.save',
          label: 'Save presentation',
          icon: Save,
          shortcut: '⌘S',
          onSelect: () => void save(),
        },
      ],
      panel: {
        label: t('slide.title', { defaultValue: 'Slide' }),
        items: [
          {
            id: 'slide.add-slide',
            label: 'Add slide',
            icon: Plus,
            onSelect: () => {
              mutate({
                ...deck,
                slides: [
                  ...deck.slides.slice(0, slideIndex + 1),
                  blankSlide(),
                  ...deck.slides.slice(slideIndex + 1),
                ],
              });
              setSlideIndex(slideIndex + 1);
            },
          },
          {
            id: 'slide.add-text',
            label: 'Add text box',
            icon: Type,
            onSelect: () => addShape('text'),
          },
          {
            id: 'slide.add-rect',
            label: 'Add rectangle',
            icon: Square,
            onSelect: () => addShape('rect'),
          },
          {
            id: 'slide.add-ellipse',
            label: 'Add ellipse',
            icon: Circle,
            onSelect: () => addShape('ellipse'),
          },
          {
            id: 'slide.present',
            label: 'Present',
            icon: Play,
            separatorBefore: true,
            onSelect: () => setPresenting(true),
          },
        ],
      },
    },
    actions: [
      {
        id: 'slide.add-slide',
        label: 'Add slide',
        icon: Plus,
        onSelect: () => {
          mutate({ ...deck, slides: [...deck.slides, blankSlide()] });
          setSlideIndex(deck.slides.length);
        },
      },
      { id: 'slide.present', label: 'Present', icon: Play, onSelect: () => setPresenting(true) },
      {
        id: 'slide.export',
        label: 'Export .pptx',
        icon: Download,
        onSelect: () => void doExport(),
      },
    ],
    status: [
      {
        id: 'slide.status',
        label: `${slideIndex + 1} / ${deck.slides.length}${dirty ? ' • unsaved' : ''}`,
      },
    ],
  });

  if (isPending) return <PanelLoading label="Loading Slide…" />;
  if (!session) return <SignInRequired />;

  const scale = canvasRef.current ? canvasRef.current.clientWidth / deck.widthIn : 80;
  const onPointerDown = (e: React.PointerEvent, shape: SlideShape, mode: 'move' | 'resize') => {
    e.stopPropagation();
    setSelectedId(shape.id);
    dragRef.current = { id: shape.id, mode, startX: e.clientX, startY: e.clientY, orig: shape };
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (ev.clientX - drag.startX) / scale;
      const dy = (ev.clientY - drag.startY) / scale;
      mutateShape(
        drag.id,
        drag.mode === 'move'
          ? { x: drag.orig.x + dx, y: drag.orig.y + dy }
          : { w: Math.max(0.2, drag.orig.w + dx), h: Math.max(0.15, drag.orig.h + dy) },
      );
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const renderSlide = (interactive: boolean) => (
    <div
      ref={interactive ? canvasRef : undefined}
      className="relative w-full shadow-lg"
      style={{ aspectRatio: `${deck.widthIn} / ${deck.heightIn}`, background: slide.background }}
      onPointerDown={
        interactive
          ? () => {
              setSelectedId(null);
              setEditingId(null);
            }
          : undefined
      }
    >
      {slide.shapes.map((shape) => {
        const pct = (v: number, total: number) => `${(v / total) * 100}%`;
        const isSelected = interactive && shape.id === selectedId;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: canvas shape drag surface
          <div
            key={shape.id}
            className="absolute"
            style={{
              left: pct(shape.x, deck.widthIn),
              top: pct(shape.y, deck.heightIn),
              width: pct(shape.w, deck.widthIn),
              height: pct(shape.h, deck.heightIn),
              transform: `rotate(${shape.rotation}deg)`,
              background:
                shape.kind === 'image' || shape.kind === 'text' ? 'transparent' : shape.fill,
              border:
                shape.lineColor !== 'transparent' ? `2px solid ${shape.lineColor}` : undefined,
              borderRadius: shape.kind === 'ellipse' ? '50%' : undefined,
              outline: isSelected ? '2px solid var(--ring)' : undefined,
              cursor: interactive ? 'move' : undefined,
            }}
            onPointerDown={interactive ? (e) => onPointerDown(e, shape, 'move') : undefined}
            onDoubleClick={interactive ? () => setEditingId(shape.id) : undefined}
          >
            {shape.kind === 'image' && shape.imageDataUrl && (
              <img
                src={shape.imageDataUrl}
                alt=""
                className="h-full w-full object-contain"
                draggable={false}
              />
            )}
            {editingId === shape.id && interactive ? (
              <textarea
                className="h-full w-full resize-none bg-transparent outline-none"
                style={{
                  fontSize: shape.fontSize * (scale / 96),
                  color: shape.color,
                  fontWeight: shape.bold ? 700 : 400,
                  textAlign: shape.align,
                }}
                value={shape.text}
                onChange={(e) => mutateShape(shape.id, { text: e.target.value })}
                onBlur={() => setEditingId(null)}
                onPointerDown={(e) => e.stopPropagation()}
              />
            ) : shape.text ? (
              <div
                className="h-full w-full overflow-hidden whitespace-pre-wrap"
                style={{
                  fontSize: shape.fontSize * (scale / 96),
                  color: shape.color,
                  fontWeight: shape.bold ? 700 : 400,
                  fontStyle: shape.italic ? 'italic' : undefined,
                  textAlign: shape.align,
                  lineHeight: 1.2,
                }}
              >
                {shape.text}
              </div>
            ) : null}
            {isSelected && (
              <div
                className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-[var(--ring)]"
                onPointerDown={(e) => onPointerDown(e, shape, 'resize')}
              />
            )}
          </div>
        );
      })}
    </div>
  );

  if (presenting) {
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: present-mode click advances; arrows handled globally
      // biome-ignore lint/a11y/useKeyWithClickEvents: arrow keys handled globally
      <div
        className="flex h-full items-center justify-center bg-black p-4"
        onClick={() => setSlideIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
      >
        {renderSlide(false)}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <input
        ref={fileRef}
        type="file"
        accept=".pptx"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void doImport(f);
          e.target.value = '';
        }}
      />
      <aside className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto border-r p-2">
        <input
          className="w-full rounded-md border bg-transparent px-2 py-1 text-sm"
          value={deck.title}
          onChange={(e) => mutate({ ...deck, title: e.target.value })}
          aria-label="Presentation title"
        />
        {deck.slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            className={`rounded-md border p-1 text-left ${i === slideIndex ? 'border-[var(--ring)]' : ''}`}
            onClick={() => {
              setSlideIndex(i);
              setSelectedId(null);
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div
              className="relative w-full overflow-hidden"
              style={{ aspectRatio: '16/9', background: s.background }}
            >
              {s.shapes.slice(0, 6).map((sh) => (
                <div
                  key={sh.id}
                  className="absolute overflow-hidden text-[6px]"
                  style={{
                    left: `${(sh.x / deck.widthIn) * 100}%`,
                    top: `${(sh.y / deck.heightIn) * 100}%`,
                    width: `${(sh.w / deck.widthIn) * 100}%`,
                    height: `${(sh.h / deck.heightIn) * 100}%`,
                    background: sh.kind === 'text' ? 'transparent' : sh.fill,
                    color: sh.color,
                  }}
                >
                  {sh.text}
                </div>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{i + 1}</span>
          </button>
        ))}
        <div className="flex gap-1">
          <button
            type="button"
            className="flex-1 rounded-md border px-2 py-1 text-xs"
            onClick={() => {
              const copy = {
                ...slide,
                id: newSlideId(),
                shapes: slide.shapes.map((sh) => ({ ...sh, id: newSlideId() })),
              };
              mutate({
                ...deck,
                slides: [
                  ...deck.slides.slice(0, slideIndex + 1),
                  copy,
                  ...deck.slides.slice(slideIndex + 1),
                ],
              });
            }}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="flex-1 rounded-md border px-2 py-1 text-xs"
            disabled={deck.slides.length <= 1}
            onClick={() => {
              mutate({ ...deck, slides: deck.slides.filter((_, i) => i !== slideIndex) });
              setSlideIndex(Math.max(0, slideIndex - 1));
            }}
          >
            Delete
          </button>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-2 overflow-auto bg-muted/40 p-6">
        {renderSlide(true)}
        <textarea
          className="min-h-16 w-full rounded-md border bg-background p-2 text-sm"
          placeholder="Speaker notes"
          value={slide.notes}
          onChange={(e) => mutateSlide((s) => ({ ...s, notes: e.target.value }))}
        />
      </main>
      <aside className="flex w-52 shrink-0 flex-col gap-3 overflow-y-auto border-l p-3 text-sm">
        <div className="flex flex-col gap-1">
          Slide background
          <ColorPicker
            value={slide.background}
            onChange={(c) => mutateSlide((s) => ({ ...s, background: c }))}
          />
        </div>
        {selected ? (
          <>
            <div className="font-medium capitalize">{selected.kind}</div>
            <label className="flex flex-col gap-1">
              Text
              <textarea
                className="rounded-md border bg-transparent p-2"
                value={selected.text}
                onChange={(e) => mutateShape(selected.id, { text: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1">
              Font size
              <input
                type="number"
                min={6}
                max={200}
                className="rounded-md border bg-transparent px-2 py-1"
                value={selected.fontSize}
                onChange={(e) =>
                  mutateShape(selected.id, { fontSize: Number(e.target.value) || 24 })
                }
              />
            </label>
            <div className="flex flex-col gap-1">
              Text colour
              <ColorPicker
                value={selected.color}
                onChange={(c) => mutateShape(selected.id, { color: c })}
              />
            </div>
            <div className="flex flex-col gap-1">
              Fill
              <ColorPicker
                value={selected.fill === 'transparent' ? '#2563eb' : selected.fill}
                onChange={(c) => mutateShape(selected.id, { fill: c })}
              />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.bold}
                onChange={(e) => mutateShape(selected.id, { bold: e.target.checked })}
              />{' '}
              Bold
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.italic}
                onChange={(e) => mutateShape(selected.id, { italic: e.target.checked })}
              />{' '}
              Italic
            </label>
            <label className="flex flex-col gap-1">
              Align
              <select
                className="rounded-md border bg-transparent px-2 py-1"
                value={selected.align}
                onChange={(e) =>
                  mutateShape(selected.id, { align: e.target.value as SlideShape['align'] })
                }
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
          </>
        ) : (
          <p className="text-muted-foreground">
            Select a shape to edit it. Double-click to edit text.
          </p>
        )}
        <label className="mt-auto flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5">
          <ImagePlus className="h-4 w-4" /> Insert image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => {
                const shape: SlideShape = {
                  id: newSlideId(),
                  kind: 'image',
                  x: 4,
                  y: 2,
                  w: 5,
                  h: 3.5,
                  rotation: 0,
                  text: '',
                  fontSize: 24,
                  bold: false,
                  italic: false,
                  color: '#111111',
                  fill: 'transparent',
                  lineColor: 'transparent',
                  align: 'left',
                  imageDataUrl: String(reader.result),
                };
                mutateSlide((s) => ({ ...s, shapes: [...s.shapes, shape] }));
                setSelectedId(shape.id);
              };
              reader.readAsDataURL(f);
            }}
          />
        </label>
      </aside>
    </div>
  );
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { loadLocalSlideDeck } from '@/components/slide/load-local-slide-deck';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { SlideCanvas } from '@/components/slide/SlideCanvas';
import { SlideInspector } from '@/components/slide/SlideInspector';
import { SlideThumbnail } from '@/components/slide/SlideThumbnail';
import { useSlideContributions } from '@/components/slide/use-slide-contributions';
import { useSlideKeybindings } from '@/components/slide/use-slide-keybindings';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import {
  applyLayoutToSlide,
  applyThemeToDeck,
  createSlideFromLayout,
  SLIDE_THEMES,
} from '@/lib/slide-layouts';
import {
  blankDeck,
  makeSlideShape,
  type Slide,
  type SlideDeck,
  type SlideLayout,
  type SlideShape,
  slideDeckSchema,
} from '@/lib/slide-model';
import {
  type AlignMode,
  type ArrangeMode,
  alignShapeToSlide,
  arrangeShape,
  duplicateSlide,
  replaceSlideText,
  visibleSlideIndexes,
} from '@/lib/slide-operations';
import { createDeckFromTemplate } from '@/lib/slide-templates';
import { useTRPC } from '@/lib/trpc';

export function SlidePanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, isPending } = useSession();
  const [deck, setDeck] = useState<SlideDeck>(loadLocalSlideDeck);
  const [deckId, setDeckId] = useState<number | null>(null);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | undefined>();
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [presentStep, setPresentStep] = useState(0);
  const [blankScreen, setBlankScreen] = useState<'black' | 'white' | null>(null);
  const [sorter, setSorter] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(false);
  const [canvasWidth, setCanvasWidth] = useState(960);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<{ past: SlideDeck[]; future: SlideDeck[] }>({ past: [], future: [] });
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    orig: SlideShape;
  } | null>(null);
  const dragSlideRef = useRef<number | null>(null);

  const list = useQuery({ ...trpc.presentations.list.queryOptions(), enabled: Boolean(session) });
  const create = useMutation(trpc.presentations.create.mutationOptions());
  const update = useMutation(trpc.presentations.update.mutationOptions());
  const exportPptx = useMutation(trpc.presentations.exportPptx.mutationOptions());
  const importPptx = useMutation(trpc.presentations.importPptx.mutationOptions());
  const duplicateDeck = useMutation(trpc.presentations.duplicate.mutationOptions());

  const slide = deck.slides[Math.min(slideIndex, deck.slides.length - 1)];
  const selected = slide.shapes.find((s) => s.id === selectedId) ?? null;
  const fontScale = canvasWidth / deck.widthIn / 72;

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe canvas after view switches
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setCanvasWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [presenting, sorter]);

  const mutate = useCallback((next: SlideDeck, recordHistory = true) => {
    if (recordHistory) {
      historyRef.current.past.push(deckRef.current);
      if (historyRef.current.past.length > 100) historyRef.current.past.shift();
      historyRef.current.future = [];
    }
    setDeck(next);
    setDirty(true);
    persistSlideDeck(next);
  }, []);
  const mutateSlide = useCallback(
    (fn: (s: Slide) => Slide) => {
      mutate({
        ...deckRef.current,
        slides: deckRef.current.slides.map((s, i) => (i === slideIndex ? fn(s) : s)),
      });
    },
    [mutate, slideIndex],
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
  const undo = useCallback(() => {
    const previous = historyRef.current.past.pop();
    if (!previous) return;
    historyRef.current.future.push(deckRef.current);
    setDeck(previous);
    setDirty(true);
    persistSlideDeck(previous);
  }, []);
  const redo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push(deckRef.current);
    setDeck(next);
    setDirty(true);
    persistSlideDeck(next);
  }, []);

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

  const addSlide = useCallback(
    (layout?: SlideLayout) => {
      const fresh = createSlideFromLayout(
        layout ?? deckRef.current.slides[slideIndex]?.layout ?? 'title-content',
        deckRef.current,
      );
      mutate({
        ...deckRef.current,
        slides: [
          ...deckRef.current.slides.slice(0, slideIndex + 1),
          fresh,
          ...deckRef.current.slides.slice(slideIndex + 1),
        ],
      });
      setSlideIndex(slideIndex + 1);
      setSelectedId(null);
    },
    [mutate, slideIndex],
  );

  const visibleIndexes = useMemo(() => visibleSlideIndexes(deck), [deck]);
  const clickSteps = useMemo(
    () =>
      slide.shapes.filter((s) => s.animation.effect !== 'none' && s.animation.start === 'on-click')
        .length,
    [slide],
  );
  const presentAdvance = useCallback(
    (direction: 1 | -1) => {
      if (direction === 1 && presentStep < clickSteps) {
        setPresentStep(presentStep + 1);
        return;
      }
      const position = visibleIndexes.indexOf(slideIndex);
      const next = visibleIndexes[position + direction];
      if (next !== undefined) {
        setSlideIndex(next);
        setPresentStep(direction === 1 ? 0 : 99);
      } else if (direction === 1) {
        setPresenting(false);
      }
    },
    [presentStep, clickSteps, visibleIndexes, slideIndex],
  );

  const startPresent = useCallback(
    (fromBeginning: boolean) => {
      setSlideIndex(
        fromBeginning ? visibleIndexes[0] : slide.hidden ? visibleIndexes[0] : slideIndex,
      );
      setPresentStep(0);
      setBlankScreen(null);
      setPresenting(true);
    },
    [visibleIndexes, slide.hidden, slideIndex],
  );

  useEffect(() => {
    if (!presenting || slide.transition.advanceAfterMs <= 0) return;
    const timer = setTimeout(() => presentAdvance(1), slide.transition.advanceAfterMs);
    return () => clearTimeout(timer);
  }, [presenting, slide, presentAdvance]);

  useSlideKeybindings({
    deck,
    slide,
    slideIndex,
    selected,
    presenting,
    blankScreen,
    editingId,
    visibleIndexes,
    save,
    startPresent,
    presentAdvance,
    setBlankScreen,
    setPresenting,
    setSlideIndex,
    setPresentStep,
    setSelectedId,
    undo,
    redo,
    addSlide,
    mutate,
    mutateSlide,
    mutateShape,
  });

  const addShape = (shape: SlideShape) => {
    mutateSlide((s) => ({ ...s, shapes: [...s.shapes, shape] }));
    setSelectedId(shape.id);
  };
  const insertKind = (kind: SlideShape['kind']) =>
    addShape(
      makeSlideShape({
        kind,
        name: kind,
        x: 4.5,
        y: 2.8,
        w: kind === 'text' ? 4.5 : 2.5,
        h: kind === 'text' ? 0.8 : kind === 'line' ? 0.05 : 1.6,
        text: kind === 'text' ? 'Text' : '',
        fontSize: 28,
        color: deck.theme.text,
        fontFamily: deck.theme.bodyFont,
        fill: kind === 'text' || kind === 'line' ? 'transparent' : deck.theme.accent,
        lineColor: kind === 'line' ? deck.theme.accent : 'transparent',
      }),
    );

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
    mutate(slideDeckSchema.parse(result.deck), false);
    historyRef.current = { past: [], future: [] };
    setDeckId(result.presentation?.id ?? null);
    setBaseUpdatedAt(result.presentation?.updatedAt);
    setSlideIndex(0);
    setDirty(false);
    toast.add({ title: `Imported ${result.deck.slides.length} slides` });
  };
  const openDeck = async (id: number) => {
    const row = await queryClient.fetchQuery(trpc.presentations.get.queryOptions({ id }));
    mutate(slideDeckSchema.parse(row.deck), false);
    historyRef.current = { past: [], future: [] };
    setDeckId(row.id);
    setBaseUpdatedAt(row.updatedAt);
    setSlideIndex(0);
    setDirty(false);
  };
  useSlideContributions({
    deck,
    slide,
    slideIndex,
    selected,
    dirty,
    sorter,
    showGrid,
    presentations: list.data ?? [],
    openDeck,
    mutate,
    mutateSlide,
    mutateShape,
    setSelectedId,
    setSlideIndex,
    setSorter,
    setShowGrid,
    addSlide,
    insertKind,
    addShape,
    save,
    undo,
    redo,
    startPresent,
    doExport,
    newPresentation: () => {
      mutate(blankDeck(), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
    },
    newFromTemplate: (templateId) => {
      mutate(createDeckFromTemplate(templateId), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
      setSelectedId(null);
    },
    saveCopy: () => {
      void duplicateDeck
        .mutateAsync({ deck: deckRef.current })
        .then((row) => {
          void queryClient.invalidateQueries({
            queryKey: trpc.presentations.list.queryKey(),
          });
          toast.add({ title: `Saved copy \u201c${row.name}\u201d` });
        })
        .catch((error) => toast.add({ title: 'Save a copy failed', description: String(error) }));
    },
    importPptx: () => fileRef.current?.click(),
  });

  if (isPending) return <PanelLoading label="Loading Slide…" />;
  if (!session) return <SignInRequired />;

  const scale = canvasWidth / deck.widthIn;
  const snap = (v: number) => (showGrid ? Math.round(v * 10) / 10 : v);
  const onPointerDown = (e: React.PointerEvent, shape: SlideShape, mode: 'move' | 'resize') => {
    e.stopPropagation();
    setSelectedId(shape.id);
    if (shape.locked) return;
    dragRef.current = { id: shape.id, mode, startX: e.clientX, startY: e.clientY, orig: shape };
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = (ev.clientX - drag.startX) / scale;
      const dy = (ev.clientY - drag.startY) / scale;
      // Drag updates bypass history; one entry is recorded on pointer-up.
      const next = {
        ...deckRef.current,
        slides: deckRef.current.slides.map((s, i) =>
          i === slideIndex
            ? {
                ...s,
                shapes: s.shapes.map((sh) =>
                  sh.id === drag.id
                    ? {
                        ...sh,
                        ...(drag.mode === 'move'
                          ? { x: snap(drag.orig.x + dx), y: snap(drag.orig.y + dy) }
                          : {
                              w: Math.max(0.2, snap(drag.orig.w + dx)),
                              h: Math.max(0.15, snap(drag.orig.h + dy)),
                            }),
                      }
                    : sh,
                ),
              }
            : s,
        ),
      };
      setDeck(next);
      setDirty(true);
      persistSlideDeck(next);
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    historyRef.current.past.push(deckRef.current);
    historyRef.current.future = [];
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const renderSlide = (target: Slide, index: number, interactive: boolean) => (
    <SlideCanvas
      deck={deck}
      target={target}
      index={index}
      interactive={interactive}
      presenting={presenting}
      presentStep={presentStep}
      showGrid={showGrid}
      scale={scale}
      fontScale={fontScale}
      selectedId={selectedId}
      editingId={editingId}
      canvasRef={canvasRef}
      onPointerDown={onPointerDown}
      onBackgroundPointerDown={() => {
        setSelectedId(null);
        setEditingId(null);
      }}
      onDoubleClick={(s) => setEditingId(s.id)}
      onTextChange={(s, text) => mutateShape(s.id, { text })}
      onEditEnd={() => setEditingId(null)}
    />
  );

  const thumbnail = (s: Slide, i: number) => (
    <SlideThumbnail
      key={s.id}
      deck={deck}
      slide={s}
      index={i}
      active={i === slideIndex}
      dragSlideRef={dragSlideRef}
      onSelect={(index) => {
        setSlideIndex(index);
        setSelectedId(null);
      }}
      onReorder={(from, to) => {
        const slides = [...deck.slides];
        const [moved] = slides.splice(from, 1);
        slides.splice(to, 0, moved);
        mutate({ ...deck, slides });
        setSlideIndex(to);
      }}
    />
  );

  if (presenting) {
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: present-mode click advances; keys handled globally
      // biome-ignore lint/a11y/useKeyWithClickEvents: arrow keys handled globally
      <div
        className="flex h-full items-center justify-center p-4"
        style={{ background: blankScreen ?? '#000000' }}
        onClick={() => {
          if (!blankScreen && slide.transition.advanceOnClick) presentAdvance(1);
        }}
      >
        {!blankScreen && (
          <div key={slide.id} className="w-full max-w-[1600px]">
            {renderSlide(slide, slideIndex, false)}
          </div>
        )}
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
          onChange={(e) => mutate({ ...deck, title: e.target.value }, false)}
          aria-label="Presentation title"
        />
        {deck.slides.map(thumbnail)}
        <div className="flex gap-1">
          <button
            type="button"
            className="flex-1 rounded-md border px-2 py-1 text-xs"
            onClick={() => {
              mutate({
                ...deck,
                slides: [
                  ...deck.slides.slice(0, slideIndex + 1),
                  duplicateSlide(slide),
                  ...deck.slides.slice(slideIndex + 1),
                ],
              });
              setSlideIndex(slideIndex + 1);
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
        <label className="mt-auto flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
          <ImagePlus className="h-4 w-4" /> Insert image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () =>
                addShape(
                  makeSlideShape({
                    kind: 'image',
                    name: f.name,
                    x: 4,
                    y: 2,
                    w: 5,
                    h: 3.5,
                    imageDataUrl: String(reader.result),
                  }),
                );
              reader.readAsDataURL(f);
            }}
          />
        </label>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-2 overflow-auto bg-muted/40 p-6">
        {sorter ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
            {deck.slides.map(thumbnail)}
          </div>
        ) : (
          <>
            <div className="mx-auto w-full" style={{ maxWidth: `${zoom * 100}%` }}>
              {renderSlide(slide, slideIndex, true)}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Zoom</span>
              <input
                type="range"
                min={0.4}
                max={1.6}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                aria-label="Canvas zoom"
              />
              <span>{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="rounded border px-2 py-0.5"
                onClick={() => setZoom(1)}
              >
                Fit
              </button>
            </div>
            <textarea
              className="min-h-16 w-full rounded-md border bg-background p-2 text-sm"
              placeholder="Speaker notes"
              value={slide.notes}
              onChange={(e) => mutateSlide((s) => ({ ...s, notes: e.target.value }))}
            />
          </>
        )}
      </main>
      <SlideInspector
        deck={deck}
        slide={slide}
        selected={selected}
        onDeck={(patch) => mutate({ ...deck, ...patch })}
        onSlide={(patch) => mutateSlide((s) => ({ ...s, ...patch }))}
        onShape={mutateShape}
        onApplyLayout={(layout) => mutateSlide((s) => applyLayoutToSlide(s, layout, deck))}
        onApplyTheme={(name) => {
          const theme = SLIDE_THEMES.find((th) => th.name === name);
          if (theme) mutate(applyThemeToDeck(deck, theme));
        }}
        onBackgroundToAll={() =>
          mutate({
            ...deck,
            slides: deck.slides.map((s) => ({ ...s, background: slide.background })),
          })
        }
        onTransitionToAll={() =>
          mutate({
            ...deck,
            slides: deck.slides.map((s) => ({ ...s, transition: slide.transition })),
          })
        }
        onArrange={(mode: ArrangeMode) => {
          if (selected)
            mutateSlide((s) => ({ ...s, shapes: arrangeShape(s.shapes, selected.id, mode) }));
        }}
        onAlign={(mode: AlignMode) => {
          if (selected)
            mutateSlide((s) => ({
              ...s,
              shapes: s.shapes.map((sh) =>
                sh.id === selected.id ? alignShapeToSlide(sh, deck, mode) : sh,
              ),
            }));
        }}
        onReplaceAll={(query, replacement) => mutate(replaceSlideText(deck, query, replacement))}
      />
    </div>
  );
}

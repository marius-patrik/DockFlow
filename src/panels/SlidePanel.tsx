import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { loadLocalSlideDeck } from '@/components/slide/load-local-slide-deck';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { SlideCanvas } from '@/components/slide/SlideCanvas';
import { SlideClipboardPane } from '@/components/slide/SlideClipboardPane';
import {
  loadEditingPrefs,
  type SlideEditingPrefs,
  saveEditingPrefs,
} from '@/components/slide/SlideEditingSection';
import { type DrawTableState, IDLE_DRAW_TABLE } from '@/components/slide/SlideInsertSection';
import { SlideInspector } from '@/components/slide/SlideInspector';
import { SlidePanelBanners } from '@/components/slide/SlidePanelBanners';
import { SlideThumbnail } from '@/components/slide/SlideThumbnail';
import { useSlideClipboard } from '@/components/slide/use-slide-clipboard';
import { useSlideContributions } from '@/components/slide/use-slide-contributions';
import { useSlideKeybindings } from '@/components/slide/use-slide-keybindings';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { applyFormat, captureFormat, moveSlides } from '@/lib/slide-clipboard';
import { groupMemberIds, makeGalleryShape } from '@/lib/slide-drawing';
import {
  autoCorrectText,
  autoFormatLine,
  autoFormatText,
  detectHyperlink,
  type SlideTextMatch,
} from '@/lib/slide-editing';
import { shouldOfferRecovery } from '@/lib/slide-file';
import { drawnTableShape } from '@/lib/slide-insert';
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
  visibleSlideIndexes,
} from '@/lib/slide-operations';
import { createDeckFromTemplate } from '@/lib/slide-templates';
import { useTRPC } from '@/lib/trpc';

const RECOVERY_KEY = 'dockflow-slide-recovery';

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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [recovery, setRecovery] = useState<SlideDeck | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [presentStep, setPresentStep] = useState(0);
  const [blankScreen, setBlankScreen] = useState<'black' | 'white' | null>(null);
  const [sorter, setSorter] = useState(false);
  const [selectedSlides, setSelectedSlides] = useState<number[]>([]);
  const [zoom, setZoom] = useState(1);
  const [editingPrefs, setEditingPrefs] = useState<SlideEditingPrefs>(loadEditingPrefs);
  const [findQuery, setFindQuery] = useState('');
  const [historyVersion, setHistoryVersion] = useState(0);
  const [repeatAction, setRepeatAction] = useState<{
    label: string;
    patch: Partial<SlideShape>;
  } | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  const [drawTable, setDrawTable] = useState<DrawTableState>(IDLE_DRAW_TABLE);
  const [canvasWidth, setCanvasWidth] = useState(960);
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<{
    past: { deck: SlideDeck; label: string }[];
    future: { deck: SlideDeck; label: string }[];
  }>({ past: [], future: [] });
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const dragRef = useRef<{
    id: string;
    mode: 'move' | 'resize' | 'rotate';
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

  void historyVersion;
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

  // AutoRecover: snapshot unsaved work every 30s; offered on open when newer.
  useEffect(() => {
    const timer = setInterval(() => {
      if (dirty) {
        localStorage.setItem(
          RECOVERY_KEY,
          JSON.stringify({ deckId, savedAt: Date.now(), deck: deckRef.current }),
        );
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [dirty, deckId]);

  const mutate = useCallback((next: SlideDeck, recordHistory = true, label = 'Edit') => {
    if (recordHistory && deckRef.current.final && next.final) return;
    if (recordHistory) {
      historyRef.current.past.push({ deck: deckRef.current, label });
      if (historyRef.current.past.length > 100) historyRef.current.past.shift();
      historyRef.current.future = [];
      setHistoryVersion((v) => v + 1);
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
      const formatKeys = Object.keys(patch).filter(
        (key) => !['text', 'x', 'y', 'w', 'h', 'listLevels'].includes(key),
      );
      if (formatKeys.length > 0) {
        setRepeatAction({ label: formatKeys.join(', '), patch });
      }
      mutateSlide((s) => ({
        ...s,
        shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, ...patch } : sh)),
      }));
    },
    [mutateSlide],
  );
  const applyHistoryDeck = useCallback((next: SlideDeck) => {
    setDeck(next);
    setDirty(true);
    persistSlideDeck(next);
    setHistoryVersion((v) => v + 1);
  }, []);
  const undo = useCallback(() => {
    const previous = historyRef.current.past.pop();
    if (!previous) return;
    historyRef.current.future.push({ deck: deckRef.current, label: previous.label });
    applyHistoryDeck(previous.deck);
  }, [applyHistoryDeck]);
  const redo = useCallback(() => {
    const next = historyRef.current.future.pop();
    if (!next) return;
    historyRef.current.past.push({ deck: deckRef.current, label: next.label });
    applyHistoryDeck(next.deck);
  }, [applyHistoryDeck]);
  const historyJump = useCallback(
    (steps: number) => {
      // Negative: undo that many steps; positive: redo (slice 9 history dropdown).
      let current = deckRef.current;
      if (steps < 0) {
        for (let i = 0; i < -steps; i++) {
          const previous = historyRef.current.past.pop();
          if (!previous) break;
          historyRef.current.future.push({ deck: current, label: previous.label });
          current = previous.deck;
        }
      } else {
        for (let i = 0; i < steps; i++) {
          const next = historyRef.current.future.pop();
          if (!next) break;
          historyRef.current.past.push({ deck: current, label: next.label });
          current = next.deck;
        }
      }
      applyHistoryDeck(current);
    },
    [applyHistoryDeck],
  );
  const repeatLast = useCallback(() => {
    if (!repeatAction || !selectedId) return;
    mutateShape(selectedId, repeatAction.patch);
  }, [mutateShape, repeatAction, selectedId]);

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

  const insertGalleryShape = (preset: string) => {
    const shape = makeGalleryShape(preset, deckRef.current.theme);
    addShape(shape);
    setSelectedIds([shape.id]);
  };
  const selectShapes = (ids: string[]) => {
    setSelectedIds(ids);
    setSelectedId(ids[ids.length - 1] ?? null);
  };

  const clipboard = useSlideClipboard({
    deckRef,
    slideIndex,
    selected,
    selectedId,
    selectedSlides,
    presenting,
    editingId,
    mutate,
    mutateSlide,
    mutateShape,
    setSlideIndex,
    setSelectedId,
    setSelectedSlides,
    addShape,
  });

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
    sorter,
    painterArmed: Boolean(clipboard.painter),
    clearPainter: () => clipboard.setPainter(null),
    copySelection: clipboard.copySelection,
    cutSelection: clipboard.cutSelection,
    pasteFromHistory: clipboard.pasteFromHistory,
    hasClipboardHistory: clipboard.clipboardHistory.length > 0,
    repeatLast,
    canRedo: historyRef.current.future.length > 0,
    setSelectedIds,
    setSelectedSlides,
  });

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
    try {
      const raw = localStorage.getItem(RECOVERY_KEY);
      const snapshot = raw ? JSON.parse(raw) : null;
      if (
        snapshot?.deckId === row.id &&
        shouldOfferRecovery(
          { ...snapshot, deck: slideDeckSchema.parse(snapshot.deck) },
          slideDeckSchema.parse(row.deck),
          row.updatedAt,
        )
      ) {
        setRecovery(slideDeckSchema.parse(snapshot.deck));
      } else {
        setRecovery(null);
      }
    } catch {
      setRecovery(null);
    }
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
    repeatLabel: repeatAction?.label ?? '',
    repeatLast,
    selectShapes,
    copySelection: clipboard.copySelection,
    cutSelection: clipboard.cutSelection,
    pasteFromHistory: clipboard.pasteFromHistory,
    pasteSpecial: (mode) => {
      const payload = clipboard.clipboardHistory[0];
      if (payload) clipboard.doPaste(payload, mode);
      else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
    },
    copyPayload: clipboard.copyPayload,
    clipboardOpen: clipboard.clipboardOpen,
    setClipboardOpen: clipboard.setClipboardOpen,
    painter: clipboard.painter,
    setPainter: clipboard.setPainter,
  });

  if (isPending) return <PanelLoading label="Loading Slide…" />;
  if (!session) return <SignInRequired />;

  const scale = canvasWidth / deck.widthIn;
  const snap = (v: number) => (showGrid ? Math.round(v * 10) / 10 : v);
  const onPointerDown = (
    e: React.PointerEvent,
    shape: SlideShape,
    mode: 'move' | 'resize' | 'rotate',
  ) => {
    e.stopPropagation();
    if (clipboard.painter && mode === 'move') {
      mutateShape(shape.id, applyFormat(shape, clipboard.painter.paint));
      if (!clipboard.painter.locked) clipboard.setPainter(null);
      setSelectedId(shape.id);
      return;
    }
    // Ctrl/Cmd-drag copies the shape, then drags the copy.
    if ((e.ctrlKey || e.metaKey) && mode === 'move' && !shape.locked) {
      const copy = { ...shape, id: Math.random().toString(36).slice(2, 10), role: 'none' as const };
      mutateSlide((sl) => ({ ...sl, shapes: [...sl.shapes, copy] }));
      setSelectedId(copy.id);
      dragRef.current = { id: copy.id, mode, startX: e.clientX, startY: e.clientY, orig: copy };
    } else {
      if (e.shiftKey && mode === 'move') {
        setSelectedIds((prev) =>
          prev.includes(shape.id) ? prev.filter((id) => id !== shape.id) : [...prev, shape.id],
        );
        setSelectedId(shape.id);
        return;
      }
      const members = groupMemberIds(slide.shapes, shape.id);
      setSelectedIds(members);
      setSelectedId(shape.id);
      if (shape.locked) return;
      dragRef.current = { id: shape.id, mode, startX: e.clientX, startY: e.clientY, orig: shape };
    }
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
                          : drag.mode === 'rotate'
                            ? {
                                rotation:
                                  Math.round(
                                    ((Math.atan2(
                                      ev.clientY - (drag.startY + (drag.orig.h / 2) * scale + 24),
                                      ev.clientX - drag.startX,
                                    ) *
                                      180) /
                                      Math.PI +
                                      90) %
                                      360,
                                  ) || 0,
                              }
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
    historyRef.current.past.push({ deck: deckRef.current, label: 'Move shape' });
    historyRef.current.future = [];
    setHistoryVersion((v) => v + 1);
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
      selectedIds={selectedIds}
      editingId={editingId}
      findQuery={findQuery}
      spellcheck={editingPrefs.spellcheck}
      drawTable={drawTable}
      onDrawTable={setDrawTable}
      canvasRef={canvasRef}
      onPointerDown={onPointerDown}
      onBackgroundPointerDown={() => {
        setSelectedId(null);
        setSelectedIds([]);
        setEditingId(null);
      }}
      onDoubleClick={(s) => setEditingId(s.id)}
      onTextChange={(s, text) => {
        // AutoCorrect/AutoFormat on word boundaries (slice 9, §2.6).
        let next = text;
        const patch: Partial<SlideShape> = {};
        if (/[\s.,;:!?)]$/.test(text)) {
          next = autoCorrectText(next, editingPrefs).text;
          if (editingPrefs.autoFormat) next = autoFormatText(next);
          const firstLine = next.split('\n')[0] ?? '';
          const formatted = autoFormatLine(firstLine);
          if (editingPrefs.autoFormat && formatted.listType !== 'none' && s.listType === 'none') {
            patch.listType = formatted.listType;
            patch.bulletChar = formatted.bulletChar;
            patch.numberStart = formatted.numberStart;
            next = [formatted.text, ...next.split('\n').slice(1)].join('\n');
          }
          const link = detectHyperlink(next);
          if (link && !s.hyperlink) patch.hyperlink = link;
        }
        mutateShape(s.id, { ...patch, text: next });
      }}
      onShapePatch={(s, patch) => mutateShape(s.id, patch)}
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
      multiSelected={selectedSlides.includes(i)}
      dragSlideRef={dragSlideRef}
      onSelect={(index, e) => {
        setSelectedId(null);
        if (e.shiftKey) {
          const from = Math.min(slideIndex, index);
          const to = Math.max(slideIndex, index);
          setSelectedSlides(Array.from({ length: to - from + 1 }, (_, k) => from + k));
        } else if (e.ctrlKey || e.metaKey) {
          setSelectedSlides((prev) =>
            prev.includes(index)
              ? prev.filter((x) => x !== index)
              : [...prev, index].sort((a, b) => a - b),
          );
          setSlideIndex(index);
        } else {
          setSelectedSlides([]);
          setSlideIndex(index);
        }
      }}
      onContextMenu={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
        setSlideIndex(index);
        setSelectedId(null);
        clipboard.setClipboardOpen(true);
      }}
      onDragStartSlide={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
      }}
      onDropSlide={(to) => {
        const from = dragSlideRef.current;
        dragSlideRef.current = null;
        if (from === null) return;
        const indexes = selectedSlides.includes(from) ? selectedSlides : [from];
        mutate(moveSlides(deck, indexes, to));
        setSlideIndex(to);
        setSelectedSlides([]);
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
      {clipboard.clipboardOpen && (
        <SlideClipboardPane
          history={clipboard.clipboardHistory}
          defaultMode={clipboard.defaultPasteMode}
          painterArmed={Boolean(clipboard.painter)}
          painterLocked={Boolean(clipboard.painter?.locked)}
          onPaste={clipboard.doPaste}
          onPasteAll={clipboard.pasteAll}
          onClear={() => clipboard.setClipboardHistory([])}
          onRemove={(index) =>
            clipboard.setClipboardHistory((history) => history.filter((_, i) => i !== index))
          }
          onDefaultMode={clipboard.setDefaultPasteMode}
          onPainter={(lock) => {
            if (clipboard.painter && !lock) clipboard.setPainter(null);
            else if (selected)
              clipboard.setPainter({ paint: captureFormat(selected), locked: lock });
            else toast.add({ title: 'Select a shape to copy its formatting' });
          }}
          onClose={() => clipboard.setClipboardOpen(false)}
        />
      )}
      <aside className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto border-r p-2">
        <input
          className="w-full rounded-md border bg-transparent px-2 py-1 text-sm"
          value={deck.title}
          disabled={deck.final}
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
        <SlidePanelBanners
          recovery={recovery}
          onRestoreRecovery={() => {
            if (recovery) mutate(recovery, false);
            setRecovery(null);
            setDirty(true);
          }}
          onDiscardRecovery={() => {
            localStorage.removeItem(RECOVERY_KEY);
            setRecovery(null);
          }}
          pasteOptions={clipboard.pasteOptions}
          onPasteOption={(mode) => {
            // Re-paste in the chosen mode instead of the last paste.
            if (!clipboard.pasteOptions) return;
            undo();
            clipboard.doPaste(clipboard.pasteOptions, mode);
          }}
          onDismissPasteOptions={() => clipboard.setPasteOptions(null)}
          final={deck.final}
        />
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
        editingPrefs={editingPrefs}
        onEditingPrefs={(prefs) => {
          setEditingPrefs(prefs);
          saveEditingPrefs(prefs);
        }}
        findQuery={findQuery}
        onFindQuery={setFindQuery}
        onJumpToMatch={(match: SlideTextMatch) => {
          setSlideIndex(match.slideIndex);
          setSelectedId(match.shapeId || null);
          setSelectedIds(match.shapeId ? [match.shapeId] : []);
        }}
        historyLabels={{
          past: historyRef.current.past.map((entry) => entry.label),
          future: historyRef.current.future.map((entry) => entry.label),
        }}
        onHistoryJump={historyJump}
        repeatLabel={repeatAction?.label ?? ''}
        onRepeat={repeatLast}
        selectedIds={selectedIds}
        onShapes={(shapes) => mutateSlide((s) => ({ ...s, shapes }))}
        onInsertShape={insertGalleryShape}
        onSelectShapes={selectShapes}
        deckId={deckId}
        onNewSlide={() => addSlide()}
        onInsertShapeObject={addShape}
        drawTable={drawTable}
        onDrawTable={setDrawTable}
        onFinishDrawTable={() => {
          if (drawTable.rect) {
            addShape(drawnTableShape(drawTable.rect, drawTable.colDividers, drawTable.rowDividers));
          }
          setDrawTable(IDLE_DRAW_TABLE);
        }}
        onReplaceDeck={(next) => mutate(next)}
        onOpenPresentation={(id) => void openDeck(id)}
        onSavedCopy={(id, updatedAt) => {
          setDeckId(id);
          setBaseUpdatedAt(updatedAt);
          setDirty(false);
        }}
        onJumpToSlide={(index) => setSlideIndex(index)}
      />
    </div>
  );
}

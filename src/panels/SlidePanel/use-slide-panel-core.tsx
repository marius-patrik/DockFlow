/** Extracted from ../SlidePanel.tsx (ratchet split): slide deck state, persistence and show-mode hook (part 1). Behavior preserved verbatim. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadLocalSlideDeck } from '@/components/slide/load-local-slide-deck';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { type DrawState, IDLE_DRAW } from '@/components/slide/SlideDrawSection';
import { loadEditingPrefs, type SlideEditingPrefs } from '@/components/slide/SlideEditingSection';
import { type DrawTableState, IDLE_DRAW_TABLE } from '@/components/slide/SlideInsertSection';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { clickStepCount } from '@/lib/slide-animations';
import {
  PASTE_MODES,
  type PasteMode,
  pastePayload,
  pushClipboardHistory,
  type SlideClipboardPayload,
  type SlideFormatPaint,
  serializeClipboardPayload,
  shapesPayload,
  slidesPayload,
} from '@/lib/slide-clipboard';
import { actionVerdict, resolveLink } from '@/lib/slide-illustrations';
import type { InkPoint } from '@/lib/slide-ink';
import { createSlideFromLayout } from '@/lib/slide-layouts';
import type { Slide, SlideDeck, SlideLayout, SlideShape } from '@/lib/slide-model';
import { deleteSlides } from '@/lib/slide-operations';
import {
  captionText,
  keepShowInk,
  normalizeShowSettings,
  rehearseKeep,
  type ShowInkStroke,
  showSequence,
} from '@/lib/slide-show';
import { transitionSound } from '@/lib/slide-transitions';
import { useTRPC } from '@/lib/trpc';

export const RECOVERY_KEY = 'dockflow-slide-recovery';
export const PASTE_MODE_KEY = 'dockflow-slide-default-paste-mode';

export function useSlidePanelCore() {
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
  const [zoomReturn, setZoomReturn] = useState<number | null>(null);
  const [blankScreen, setBlankScreen] = useState<'black' | 'white' | null>(null);
  const [showTool, setShowTool] = useState<'arrow' | 'pen' | 'highlighter' | 'laser' | 'eraser'>(
    'arrow',
  );
  const [showInk, setShowInk] = useState<ShowInkStroke[]>([]);
  const [showPaused, setShowPaused] = useState(false);
  const [showAllSlides, setShowAllSlides] = useState(false);
  const [showZoom, setShowZoom] = useState(false);
  const [pointerHidden, setPointerHidden] = useState(false);
  const [typedNumber, setTypedNumber] = useState('');
  const [rehearsing, setRehearsing] = useState(false);
  const [showElapsed, setShowElapsed] = useState(0);
  const showStartedRef = useRef(0);
  const rehearseRef = useRef<{ timings: Record<number, number>; slideStarted: number }>({
    timings: {},
    slideStarted: 0,
  });
  const inkStrokeRef = useRef<ShowInkStroke | null>(null);
  const touchRef = useRef<number | null>(null);
  const [sorter, setSorter] = useState(false);
  const [transitionPreviewNonce, setTransitionPreviewNonce] = useState(0);
  const [transitionPainter, setTransitionPainter] = useState<{
    from: number;
    locked: boolean;
  } | null>(null);
  const [selectedSlides, setSelectedSlides] = useState<number[]>([]);
  const [clipboardHistory, setClipboardHistory] = useState<SlideClipboardPayload[]>([]);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const [defaultPasteMode, setDefaultPasteModeState] = useState<PasteMode>(() => {
    const stored = localStorage.getItem(PASTE_MODE_KEY);
    return PASTE_MODES.includes(stored as PasteMode) ? (stored as PasteMode) : 'keep-source';
  });
  const [painter, setPainter] = useState<{ paint: SlideFormatPaint; locked: boolean } | null>(null);
  const [pasteOptions, setPasteOptions] = useState<SlideClipboardPayload | null>(null);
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
  const [draw, setDraw] = useState<DrawState>(IDLE_DRAW);
  const [_liveStroke, _setLiveStroke] = useState<InkPoint[]>([]);
  const _strokeStartRef = useRef(0);
  const _drawDragRef = useRef<{ x: number; y: number } | null>(null);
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
  const addShapeRef = useRef<(shape: SlideShape) => void>(() => {});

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

  useEffect(() => {
    void [presenting, sorter]; // trigger only: re-observe canvas after view switches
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

  const copyPayload = useCallback((payload: SlideClipboardPayload) => {
    setClipboardHistory((history) => pushClipboardHistory(history, payload));
    void navigator.clipboard?.writeText(serializeClipboardPayload(payload)).catch(() => {});
  }, []);
  const doPaste = useCallback(
    (payload: SlideClipboardPayload, mode: PasteMode = defaultPasteMode) => {
      const result = pastePayload(deckRef.current, slideIndex, payload, mode);
      mutate(result.deck);
      setSlideIndex(result.slideIndex);
      setSelectedId(result.selectedShapeId);
      setPasteOptions(payload);
    },
    [defaultPasteMode, mutate, slideIndex],
  );
  const copySelection = useCallback(() => {
    const current = deckRef.current;
    if (selected) copyPayload(shapesPayload([selected], current.theme));
    else {
      const indexes = selectedSlides.length > 0 ? selectedSlides : [slideIndex];
      copyPayload(
        slidesPayload(
          indexes.map((i) => current.slides[i]),
          current.theme,
        ),
      );
    }
  }, [copyPayload, selected, selectedSlides, slideIndex]);
  const cutSelection = useCallback(() => {
    copySelection();
    if (selected) {
      mutateSlide((sl) => ({ ...sl, shapes: sl.shapes.filter((sh) => sh.id !== selected.id) }));
      setSelectedId(null);
    } else if (deckRef.current.slides.length > 1) {
      const indexes = selectedSlides.length > 0 ? selectedSlides : [slideIndex];
      mutate(deleteSlides(deckRef.current, indexes));
      setSelectedSlides([]);
      setSlideIndex(Math.max(0, slideIndex - 1));
    }
  }, [copySelection, mutate, mutateSlide, selected, selectedSlides, slideIndex]);
  const pasteFromHistory = useCallback(() => {
    const payload = clipboardHistory[0];
    if (payload) doPaste(payload);
    else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
  }, [clipboardHistory, doPaste]);

  const clipboard = {
    copySelection,
    cutSelection,
    pasteFromHistory,
    copyPayload,
    doPaste,
    pasteAll: () => {
      for (const payload of [...clipboardHistory].reverse()) doPaste(payload);
    },
    clipboardHistory,
    setClipboardHistory,
    clipboardOpen,
    setClipboardOpen,
    defaultPasteMode,
    setDefaultPasteMode: (mode: PasteMode) => {
      setDefaultPasteModeState(mode);
      localStorage.setItem(PASTE_MODE_KEY, mode);
    },
    painter,
    setPainter,
    pasteOptions,
    setPasteOptions,
  };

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

  const visibleIndexes = useMemo(() => showSequence(deck), [deck]);
  const showSettings = normalizeShowSettings(deck.showSettings);
  const presenterPosition = visibleIndexes.indexOf(slideIndex);
  const presenter = {
    position: presenterPosition >= 0 ? presenterPosition + 1 : slideIndex + 1,
    total: visibleIndexes.length || deck.slides.length,
    title: slide.shapes.find((s) => s.role === 'title')?.text ?? deck.title,
    notes: slide.notes,
    nextIndex:
      presenterPosition >= 0 && presenterPosition + 1 < visibleIndexes.length
        ? (visibleIndexes[presenterPosition + 1] ?? null)
        : null,
    sequence: visibleIndexes,
  };
  const captions = captionText(deck, slideIndex);
  const clickSteps = useMemo(() => clickStepCount(slide), [slide]);
  const endShow = useCallback(() => {
    if (rehearsing) {
      const timings = {
        ...rehearseRef.current.timings,
        [slideIndex]: Date.now() - rehearseRef.current.slideStarted,
      };
      if (window.confirm('Keep rehearsed timings?')) {
        mutate(
          rehearseKeep(deckRef.current, { timings, totalMs: Date.now() - showStartedRef.current }),
        );
      }
      setRehearsing(false);
    } else if (showInk.length && window.confirm('Keep ink annotations?')) {
      mutate(keepShowInk(deckRef.current, showInk));
    }
    setShowInk([]);
    setPresenting(false);
    setBlankScreen(null);
  }, [rehearsing, showInk, slideIndex, mutate]);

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
      } else if (direction === 1 && zoomReturn !== null) {
        // Zoom links return to the linking slide after the target.
        setSlideIndex(zoomReturn);
        setZoomReturn(null);
        setPresentStep(99);
      } else if (direction === 1 && (showSettings.loop || showSettings.type === 'kiosk')) {
        setSlideIndex(visibleIndexes[0]);
        setPresentStep(0);
      } else if (direction === 1) {
        endShow();
      }
    },
    [
      presentStep,
      clickSteps,
      visibleIndexes,
      slideIndex,
      zoomReturn,
      showSettings.loop,
      showSettings.type,
      endShow,
    ],
  );

  const startPresent = useCallback(
    (fromBeginning: boolean) => {
      setSlideIndex(
        fromBeginning ? visibleIndexes[0] : slide.hidden ? visibleIndexes[0] : slideIndex,
      );
      setPresentStep(showSettings.withoutAnimation ? 99 : 0);
      setBlankScreen(null);
      setShowPaused(false);
      setShowAllSlides(false);
      setShowInk([]);
      showStartedRef.current = Date.now();
      rehearseRef.current = { timings: {}, slideStarted: Date.now() };
      setPresenting(true);
    },
    [visibleIndexes, slide.hidden, slideIndex, showSettings.withoutAnimation],
  );

  const _followLink = useCallback(
    (shape: SlideShape) => {
      if (shape.actionKind !== 'none' && shape.actionKind !== 'hyperlink') {
        toast.add({ title: actionVerdict(shape).reason });
        return;
      }
      const resolved = resolveLink(deck, shape, slideIndex);
      if (resolved.action === 'url') window.open(resolved.href, '_blank', 'noreferrer');
      else if (resolved.action === 'slide') {
        if (resolved.returnTo !== undefined) setZoomReturn(resolved.returnTo);
        setSlideIndex(resolved.slideIndex);
        setPresentStep(0);
      } else if (resolved.action === 'customShow') {
        setSlideIndex(resolved.slideIndexes[0]);
        setPresentStep(0);
        toast.add({ title: `${resolved.name}: ${resolved.slideIndexes.length} slides` });
      } else if (resolved.action === 'file') {
        toast.add({ title: `File link: ${resolved.path}` });
      } else if (resolved.action === 'newDocument') {
        toast.add({ title: `New document link: ${resolved.name}` });
      } else toast.add({ title: resolved.reason });
    },
    [deck, slideIndex],
  );

  useEffect(() => {
    if (
      !presenting ||
      showPaused ||
      !showSettings.useTimings ||
      showSettings.advanceMode !== 'timings' ||
      slide.transition.advanceAfterMs <= 0
    )
      return;
    const timer = setTimeout(() => presentAdvance(1), slide.transition.advanceAfterMs);
    return () => clearTimeout(timer);
  }, [
    presenting,
    slide,
    presentAdvance,
    showPaused,
    showSettings.useTimings,
    showSettings.advanceMode,
  ]);

  // Transition sound in present mode (slice 16): built-in synth or
  // custom file; loop until the next slide's sound replaces it.
  useEffect(() => {
    if (!presenting || slide.transition.sound === 'none') return;
    let audio: HTMLAudioElement | null = null;
    let ctx: AudioContext | null = null;
    let osc: OscillatorNode | null = null;
    if (slide.transition.sound === 'custom' && slide.transition.soundDataUrl) {
      audio = new Audio(slide.transition.soundDataUrl);
      audio.loop = slide.transition.soundLoop;
      void audio.play().catch(() => {});
    } else {
      const snd = transitionSound(slide.transition.sound);
      if (snd && snd.seconds > 0) {
        ctx = new AudioContext();
        osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = snd.wave;
        osc.frequency.setValueAtTime(snd.fromHz, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(1, snd.toHz),
          ctx.currentTime + snd.seconds,
        );
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + snd.seconds);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        if (!slide.transition.soundLoop) osc.stop(ctx.currentTime + snd.seconds);
      }
    }
    return () => {
      audio?.pause();
      try {
        osc?.stop();
      } catch {
        /* already stopped */
      }
      void ctx?.close().catch(() => {});
    };
  }, [presenting, slide]);

  useEffect(() => {
    if (!presenting) return;
    const timer = setInterval(() => setShowElapsed(Date.now() - showStartedRef.current), 500);
    return () => clearInterval(timer);
  }, [presenting]);
  return {
    trpc,
    queryClient,
    session,
    isPending,
    deck,
    setDeck,
    deckId,
    setDeckId,
    setBaseUpdatedAt,
    slideIndex,
    setSlideIndex,
    selectedId,
    setSelectedId,
    selectedIds,
    setSelectedIds,
    editingId,
    setEditingId,
    dirty,
    setDirty,
    recovery,
    setRecovery,
    presenting,
    presentStep,
    setPresentStep,
    blankScreen,
    setBlankScreen,
    showTool,
    setShowTool,
    showInk,
    setShowInk,
    showPaused,
    setShowPaused,
    showAllSlides,
    setShowAllSlides,
    showZoom,
    setShowZoom,
    pointerHidden,
    setPointerHidden,
    typedNumber,
    setTypedNumber,
    rehearsing,
    setRehearsing,
    showElapsed,
    rehearseRef,
    inkStrokeRef,
    touchRef,
    sorter,
    setSorter,
    transitionPreviewNonce,
    setTransitionPreviewNonce,
    transitionPainter,
    setTransitionPainter,
    selectedSlides,
    setSelectedSlides,
    clipboardHistory,
    setClipboardHistory,
    painter,
    setPainter,
    zoom,
    setZoom,
    editingPrefs,
    setEditingPrefs,
    findQuery,
    setFindQuery,
    setHistoryVersion,
    repeatAction,
    showGrid,
    setShowGrid,
    drawTable,
    setDrawTable,
    draw,
    setDraw,
    canvasWidth,
    canvasRef,
    fileRef,
    historyRef,
    deckRef,
    dragRef,
    dragSlideRef,
    addShapeRef,
    list,
    exportPptx,
    importPptx,
    duplicateDeck,
    slide,
    selected,
    fontScale,
    mutate,
    mutateSlide,
    mutateShape,
    undo,
    redo,
    historyJump,
    repeatLast,
    doPaste,
    copySelection,
    cutSelection,
    pasteFromHistory,
    save,
    addSlide,
    visibleIndexes,
    showSettings,
    clipboard,
    presenter,
    captions,
    endShow,
    presentAdvance,
    startPresent,
  };
}

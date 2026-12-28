import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { loadLocalSlideDeck } from '@/components/slide/load-local-slide-deck';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { SlideCanvas } from '@/components/slide/SlideCanvas';
import { SlideClipboardPane } from '@/components/slide/SlideClipboardPane';
import { type DrawState, IDLE_DRAW } from '@/components/slide/SlideDrawSection';
import {
  loadEditingPrefs,
  type SlideEditingPrefs,
  saveEditingPrefs,
} from '@/components/slide/SlideEditingSection';
import { type DrawTableState, IDLE_DRAW_TABLE } from '@/components/slide/SlideInsertSection';
import { SlideInspector } from '@/components/slide/SlideInspector';
import { SlideThumbnail } from '@/components/slide/SlideThumbnail';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { clickStepCount } from '@/lib/slide-animations';
import {
  applyFormat,
  captureFormat,
  moveSlides,
  PASTE_MODES,
  type PasteMode,
  parseClipboardPayload,
  pastePayload,
  pushClipboardHistory,
  type SlideClipboardPayload,
  type SlideFormatPaint,
  serializeClipboardPayload,
  shapesPayload,
  slidesPayload,
} from '@/lib/slide-clipboard';
import { groupMemberIds, makeGalleryShape } from '@/lib/slide-drawing';
import {
  autoCorrectText,
  autoFormatLine,
  autoFormatText,
  detectHyperlink,
  type SlideTextMatch,
  selectAllShapeIds,
  smartPasteSpacing,
} from '@/lib/slide-editing';
import { shouldOfferRecovery } from '@/lib/slide-file';
import { stepFontSize } from '@/lib/slide-font';
import { actionVerdict, resolveLink } from '@/lib/slide-illustrations';
import { type InkPoint, isInk, moveInk, resizeInk } from '@/lib/slide-ink';
import { drawnTableShape } from '@/lib/slide-insert';
import { applyLayoutToSlide, createSlideFromLayout } from '@/lib/slide-layouts';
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
  deleteSlides,
  duplicateShape,
  duplicateSlide,
} from '@/lib/slide-operations';
import { shiftListLevels } from '@/lib/slide-paragraph';
import {
  captionText,
  formatShowClock,
  jumpToSlideNumber,
  keepShowInk,
  normalizeShowSettings,
  rehearseKeep,
  type ShowInkStroke,
  showKeyAction,
  showSequence,
} from '@/lib/slide-show';
import { createDeckFromTemplate, SLIDE_TEMPLATES } from '@/lib/slide-templates';
import { transitionSound } from '@/lib/slide-transitions';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';

const RECOVERY_KEY = 'dockflow-slide-recovery';
const PASTE_MODE_KEY = 'dockflow-slide-default-paste-mode';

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        startPresent(!e.shiftKey);
        return;
      }
      if (presenting) {
        if (/^[0-9]$/.test(e.key)) {
          setTypedNumber((v) => v + e.key);
          return;
        }
        if (e.key === 'Enter' && typedNumber) {
          const target = jumpToSlideNumber(deck, typedNumber);
          if (target !== null) {
            setSlideIndex(target);
            setPresentStep(0);
          }
          setTypedNumber('');
          return;
        }
        const action = showKeyAction(e.key, e.ctrlKey || e.metaKey);
        if (showSettings.type === 'kiosk' && action !== 'end') return;
        if (action === 'next') {
          if (rehearsing) {
            rehearseRef.current.timings[slideIndex] = Date.now() - rehearseRef.current.slideStarted;
            rehearseRef.current.slideStarted = Date.now();
          }
          presentAdvance(1);
        } else if (action === 'previous') presentAdvance(-1);
        else if (action === 'first') {
          setSlideIndex(visibleIndexes[0]);
          setPresentStep(0);
        } else if (action === 'last') {
          setSlideIndex(visibleIndexes[visibleIndexes.length - 1]);
          setPresentStep(99);
        } else if (action === 'black') setBlankScreen(blankScreen === 'black' ? null : 'black');
        else if (action === 'white') setBlankScreen(blankScreen === 'white' ? null : 'white');
        else if (action === 'pause') setShowPaused((v) => !v);
        else if (action === 'pen') setShowTool('pen');
        else if (action === 'arrow') setShowTool('arrow');
        else if (action === 'eraser') setShowTool('eraser');
        else if (action === 'hidePointer') setPointerHidden((v) => !v);
        else if (action === 'end') endShow();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && ['f', 'h'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        document
          .getElementById(e.key.toLowerCase() === 'f' ? 'slide-find-input' : 'slide-replace-input')
          ?.focus();
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        repeatLast();
        return;
      }
      if (typing || editingId) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        // Context-aware Select All: shapes, or slides in the sorter.
        e.preventDefault();
        if (sorter) setSelectedSlides(deck.slides.map((_, i) => i));
        else {
          const ids = selectAllShapeIds(slide);
          setSelectedIds(ids);
          setSelectedId(ids[ids.length - 1] ?? null);
        }
        return;
      }
      if (e.key === 'Escape' && painter) {
        setPainter(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        cutSelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        // The paste event handles system-clipboard payloads; this covers
        // the in-app history when no paste event payload arrives.
        if (clipboardHistory.length > 0) {
          e.preventDefault();
          pasteFromHistory();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        // Ctrl+Y redoes, or repeats the last action when nothing to redo.
        if (historyRef.current.future.length > 0) redo();
        else repeatLast();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        addSlide();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selected) {
          const copy = duplicateShape(selected);
          mutateSlide((s) => ({ ...s, shapes: [...s.shapes, copy] }));
          setSelectedId(copy.id);
        } else {
          mutate({
            ...deck,
            slides: [
              ...deck.slides.slice(0, slideIndex + 1),
              duplicateSlide(slide),
              ...deck.slides.slice(slideIndex + 1),
            ],
          });
          setSlideIndex(slideIndex + 1);
        }
      } else if (
        selected &&
        (e.metaKey || e.ctrlKey) &&
        ['b', 'i', 'u'].includes(e.key.toLowerCase())
      ) {
        e.preventDefault();
        const key = e.key.toLowerCase();
        mutateShape(
          selected.id,
          key === 'b'
            ? { bold: !selected.bold }
            : key === 'i'
              ? { italic: !selected.italic }
              : { underline: !selected.underline },
        );
      } else if (selected && (e.metaKey || e.ctrlKey) && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        mutateShape(selected.id, {
          fontSize: stepFontSize(selected.fontSize, e.key === ']' ? 1 : -1),
        });
      } else if (
        selected &&
        (e.metaKey || e.ctrlKey) &&
        ['l', 'e', 'r', 'j'].includes(e.key.toLowerCase())
      ) {
        // Paragraph alignment Ctrl+L/E/R/J (slice 7, §2.4).
        e.preventDefault();
        const align = { l: 'left', e: 'center', r: 'right', j: 'justify' }[
          e.key.toLowerCase()
        ] as SlideShape['align'];
        mutateShape(selected.id, { align });
      } else if (
        selected &&
        e.altKey &&
        e.shiftKey &&
        (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
      ) {
        // Multilevel list promote/demote (slice 7, §2.4).
        e.preventDefault();
        const all = selected.text.split('\n').map((_, i) => i);
        mutateShape(selected.id, {
          listLevels: shiftListLevels(selected, all, e.key === 'ArrowRight' ? 1 : -1),
        });
      } else if (selected && (e.key === 'Delete' || e.key === 'Backspace')) {
        mutateSlide((s) => ({ ...s, shapes: s.shapes.filter((sh) => sh.id !== selected.id) }));
        setSelectedId(null);
      } else if (selected && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 0.5 : 0.05;
        mutateShape(selected.id, {
          x: selected.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0),
          y: selected.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0),
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    save,
    presenting,
    presentAdvance,
    visibleIndexes,
    blankScreen,
    editingId,
    selected,
    undo,
    redo,
    addSlide,
    mutateSlide,
    mutateShape,
    deck,
    slide,
    slideIndex,
    mutate,
    startPresent,
    painter,
    copySelection,
    cutSelection,
    clipboardHistory,
    pasteFromHistory,
    repeatLast,
    sorter,
    typedNumber,
    showSettings.type,
    rehearsing,
    endShow,
  ]);

  // Cross-app paste: Dockflow payloads, plain/HTML text and images.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        presenting ||
        editingId ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
        return;
      const data = e.clipboardData;
      if (!data) return;
      const payload = parseClipboardPayload(data.getData('text/plain'));
      if (payload) {
        e.preventDefault();
        setClipboardHistory((history) => pushClipboardHistory(history, payload));
        doPaste(payload);
        return;
      }
      const image = [...data.files].find((f) => f.type.startsWith('image/'));
      if (image) {
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () =>
          addShapeRef.current(
            makeSlideShape({
              kind: 'image',
              name: image.name || 'Pasted image',
              x: 4,
              y: 2,
              w: 5,
              h: 3.5,
              imageDataUrl: String(reader.result),
            }),
          );
        reader.readAsDataURL(image);
        return;
      }
      const html = data.getData('text/html');
      const text = data.getData('text/plain') || html.replace(/<[^>]+>/g, ' ').trim();
      if (text) {
        e.preventDefault();
        const current = deckRef.current.slides[slideIndex];
        const target = current?.shapes.find((sh) => sh.id === selectedId);
        if (target && target.kind !== 'table' && target.kind !== 'chart') {
          // Smart cut-and-paste spacing into the selected shape.
          mutateShape(target.id, { text: smartPasteSpacing(target.text, text, '') });
        } else {
          doPaste({ kind: 'text', text });
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [presenting, editingId, doPaste, mutateShape, selectedId, slideIndex]);

  const addShape = (shape: SlideShape) => {
    mutateSlide((s) => ({ ...s, shapes: [...s.shapes, shape] }));
    setSelectedId(shape.id);
  };
  addShapeRef.current = addShape;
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
  useToolbarContributions('slide', {
    actions: [
      {
        id: 'slide.new',
        label: 'New presentation',
        onSelect: () => {
          mutate(blankDeck(), false);
          historyRef.current = { past: [], future: [] };
          setDeckId(null);
          setSlideIndex(0);
        },
      },
      { id: 'slide.save', label: 'Save', disabled: !dirty, onSelect: () => void save() },
      { id: 'slide.undo', label: 'Undo', onSelect: undo },
      { id: 'slide.redo', label: 'Redo', onSelect: redo },
      { id: 'slide.add-slide', label: 'Add slide', onSelect: () => addSlide() },
      { id: 'slide.present', label: 'Present', onSelect: () => startPresent(false) },
      { id: 'slide.export', label: 'Export PPTX', onSelect: () => void doExport() },
      {
        id: 'slide.open',
        label: 'Open presentation',
        submenu: (list.data ?? []).map((row) => ({
          id: `slide.open.${row.id}`,
          label: row.name,
          onSelect: () => void openDeck(row.id),
        })),
      },
      {
        id: 'slide.new-from-template',
        label: 'New from template',
        submenu: SLIDE_TEMPLATES.map((template) => ({
          id: `slide.template.${template.id}`,
          label: template.name,
          onSelect: () => {
            mutate(createDeckFromTemplate(template.id), false);
            historyRef.current = { past: [], future: [] };
            setDeckId(null);
            setSlideIndex(0);
            setSelectedId(null);
          },
        })),
      },
      {
        id: 'slide.save-copy',
        label: 'Save a copy',
        onSelect: () => {
          void duplicateDeck
            .mutateAsync({ deck: deckRef.current })
            .then((row) => {
              void queryClient.invalidateQueries({
                queryKey: trpc.presentations.list.queryKey(),
              });
              toast.add({ title: `Saved copy "${row.name}"` });
            })
            .catch((error) =>
              toast.add({ title: 'Save a copy failed', description: String(error) }),
            );
        },
      },
      {
        id: 'slide.insert',
        label: 'Insert',
        submenu: [
          { id: 'slide.insert.text', label: 'Text box', onSelect: () => insertKind('text') },
          { id: 'slide.insert.shape', label: 'Shape', onSelect: () => insertKind('rect') },
          { id: 'slide.insert.line', label: 'Line', onSelect: () => insertKind('line') },
        ],
      },
      {
        id: 'slide.sorter',
        label: 'Slide sorter',
        checked: sorter,
        onSelect: () => setSorter(!sorter),
      },
      {
        id: 'slide.grid',
        label: 'Show grid',
        checked: showGrid,
        onSelect: () => setShowGrid(!showGrid),
      },
    ],
    menus: {
      edit: [
        { id: 'edit.copy', label: 'Copy', onSelect: clipboard.copySelection },
        { id: 'edit.cut', label: 'Cut', onSelect: clipboard.cutSelection },
        { id: 'edit.paste', label: 'Paste', onSelect: clipboard.pasteFromHistory },
        {
          id: 'slide.clipboard',
          label: 'Clipboard pane',
          checked: clipboard.clipboardOpen,
          onSelect: () => clipboard.setClipboardOpen(!clipboard.clipboardOpen),
        },
      ],
    },
    status: [
      {
        id: 'slide.position',
        label: `Slide ${slideIndex + 1} of ${deck.slides.length}${dirty ? ' · unsaved' : ''}`,
      },
    ],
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
                          ? isInk(drag.orig)
                            ? moveInk(drag.orig, snap(dx), snap(dy))
                            : { x: snap(drag.orig.x + dx), y: snap(drag.orig.y + dy) }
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
                            : isInk(drag.orig)
                              ? resizeInk(
                                  drag.orig,
                                  Math.max(0.2, snap(drag.orig.w + dx)),
                                  Math.max(0.15, snap(drag.orig.h + dy)),
                                )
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
        className="flex h-full flex-col p-4"
        style={{ background: blankScreen ?? '#000000', cursor: pointerHidden ? 'none' : undefined }}
        onClick={(e) => {
          if (e.ctrlKey) {
            setShowTool('laser');
            return;
          }
          if (!blankScreen && showTool === 'arrow' && slide.transition.advanceOnClick)
            presentAdvance(1);
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > 40) presentAdvance(e.deltaY > 0 ? 1 : -1);
        }}
        onTouchStart={(e) => {
          touchRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchRef.current;
          touchRef.current = null;
          const end = e.changedTouches[0]?.clientX ?? start;
          if (start !== null && end !== null && Math.abs(end - start) > 50)
            presentAdvance(end < start ? 1 : -1);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div aria-live="polite" className="sr-only">
          Slide {presenter.position} of {presenter.total}: {presenter.title}
        </div>
        {!blankScreen && (
          <div
            className={`flex min-h-0 flex-1 gap-4 ${showSettings.presenterView ? '' : 'items-center justify-center'}`}
          >
            <div
              key={slide.id}
              className="relative w-full max-w-[1600px] self-center"
              style={showZoom ? { transform: 'scale(1.6)', transformOrigin: 'center' } : undefined}
              onPointerDown={(e) => {
                if (showTool !== 'pen' && showTool !== 'highlighter' && showTool !== 'eraser')
                  return;
                const r = e.currentTarget.getBoundingClientRect();
                const point = {
                  x: (e.clientX - r.left) / r.width,
                  y: (e.clientY - r.top) / r.height,
                };
                if (showTool === 'eraser') {
                  setShowInk((ink) =>
                    ink.filter(
                      (stroke) =>
                        stroke.slideIndex !== slideIndex ||
                        !stroke.points.some(
                          (pt) => Math.hypot(pt.x - point.x, pt.y - point.y) < 0.05,
                        ),
                    ),
                  );
                  return;
                }
                inkStrokeRef.current = {
                  slideIndex,
                  tool: showTool,
                  color: showTool === 'pen' ? '#ef4444' : '#facc15',
                  points: [point],
                };
              }}
              onPointerMove={(e) => {
                if (!inkStrokeRef.current) return;
                const r = e.currentTarget.getBoundingClientRect();
                inkStrokeRef.current.points.push({
                  x: (e.clientX - r.left) / r.width,
                  y: (e.clientY - r.top) / r.height,
                });
                setShowInk((ink) => [
                  ...ink.filter((x) => x !== inkStrokeRef.current),
                  inkStrokeRef.current as ShowInkStroke,
                ]);
              }}
              onPointerUp={() => {
                inkStrokeRef.current = null;
              }}
            >
              {renderSlide(slide, slideIndex, false)}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {showInk
                  .filter((stroke) => stroke.slideIndex === slideIndex)
                  .map((stroke, i) => (
                    <polyline
                      key={`${stroke.slideIndex}-${stroke.color}-${stroke.points.length}-${stroke.points[0]?.x ?? 0}`}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={stroke.tool === 'pen' ? 0.4 : 1.2}
                      strokeOpacity={stroke.tool === 'pen' ? 1 : 0.5}
                      points={stroke.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')}
                    />
                  ))}
              </svg>
              {captions && (
                <div
                  className={`absolute inset-x-0 ${showSettings.captionPosition === 'top' ? 'top-2' : 'bottom-2'} mx-auto w-fit max-w-[90%] rounded bg-black/80 px-3 py-1 text-center text-white ${showSettings.captionFontSize === 'large' ? 'text-2xl' : showSettings.captionFontSize === 'small' ? 'text-sm' : 'text-lg'}`}
                >
                  {captions}
                </div>
              )}
            </div>
            {showSettings.presenterView && (
              <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto rounded bg-neutral-900 p-3 text-white">
                <div className="text-sm">
                  {formatShowClock(showElapsed)} · {new Date().toLocaleTimeString()} ·{' '}
                  {presenter.position}/{presenter.total}
                </div>
                {presenter.nextIndex !== null && (
                  <div>
                    <div className="mb-1 text-xs opacity-70">Next</div>
                    {renderSlide(deck.slides[presenter.nextIndex], presenter.nextIndex, false)}
                  </div>
                )}
                <div className="whitespace-pre-wrap text-sm">{presenter.notes || 'No notes'}</div>
                <button
                  type="button"
                  className="rounded border px-2 py-1 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAllSlides((v) => !v);
                  }}
                >
                  See all slides
                </button>
                {showAllSlides && (
                  <div className="grid grid-cols-3 gap-1">
                    {presenter.sequence.map((i) => (
                      <button
                        key={i}
                        type="button"
                        className="rounded border p-1 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSlideIndex(i);
                          setPresentStep(0);
                          setShowAllSlides(false);
                        }}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
        <div
          role="toolbar"
          aria-label="Presentation tools"
          className="flex flex-wrap items-center gap-1 pt-2 text-white"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {toolButton('arrow', 'Arrow')}
          {toolButton('pen', 'Pen')}
          {toolButton('highlighter', 'Highlighter')}
          {toolButton('laser', 'Laser')}
          {toolButton('eraser', 'Eraser')}
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setBlankScreen(blankScreen === 'black' ? null : 'black')}
          >
            Black
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setBlankScreen(blankScreen === 'white' ? null : 'white')}
          >
            White
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setShowPaused((v) => !v)}
          >
            {showPaused ? 'Resume' : 'Pause'}
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => setShowZoom((v) => !v)}
          >
            Zoom
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => presentAdvance(-1)}
          >
            Previous
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={() => presentAdvance(1)}
          >
            Next
          </button>
          <span className="text-xs">
            {rehearsing
              ? `Rehearsing ${formatShowClock(showElapsed)}`
              : `${presenter.position}/${presenter.total}`}
            {typedNumber ? ` · go to ${typedNumber}` : ''}
          </span>
          <button
            type="button"
            className="ml-auto rounded border px-2 py-1 text-xs"
            onClick={endShow}
          >
            End show
          </button>
        </div>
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
            <div
              key={transitionPreviewNonce}
              className="mx-auto w-full"
              style={{ maxWidth: `${zoom * 100}%` }}
            >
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
        onTransitionPreview={() => setTransitionPreviewNonce((n) => n + 1)}
        onArmTransitionPainter={(locked) =>
          setTransitionPainter((prev) => (prev && !locked ? null : { from: slideIndex, locked }))
        }
        transitionPainterArmed={transitionPainter !== null}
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
        draw={draw}
        onDraw={setDraw}
        onDrawTable={setDrawTable}
        onFinishDrawTable={() => {
          if (drawTable.rect) {
            addShape(drawnTableShape(drawTable.rect, drawTable.colDividers, drawTable.rowDividers));
          }
          setDrawTable(IDLE_DRAW_TABLE);
        }}
        onReplaceDeck={(next) => mutate(next)}
        onPresent={(fromBeginning) => startPresent(fromBeginning)}
        onRehearse={() => {
          setRehearsing(true);
          startPresent(true);
        }}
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

function SlidePanelBanners({
  recovery,
  onRestoreRecovery,
  onDiscardRecovery,
  pasteOptions,
  onPasteOption,
  onDismissPasteOptions,
  final,
}: {
  recovery: SlideDeck | null;
  onRestoreRecovery: () => void;
  onDiscardRecovery: () => void;
  pasteOptions: SlideClipboardPayload | null;
  onPasteOption: (mode: PasteMode) => void;
  onDismissPasteOptions: () => void;
  final: boolean | undefined;
}) {
  return (
    <>
      {recovery && (
        <div className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="flex-1">A newer recovered copy of this presentation is available.</span>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={onRestoreRecovery}
          >
            Restore
          </button>
          <button
            type="button"
            className="rounded border px-2 py-1 text-xs"
            onClick={onDiscardRecovery}
          >
            Discard
          </button>
        </div>
      )}
      {pasteOptions && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span>Paste options:</span>
          {PASTE_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              className="rounded border px-2 py-1 text-xs"
              onClick={() => onPasteOption(mode)}
            >
              {mode}
            </button>
          ))}
          <button
            type="button"
            className="ml-auto rounded border px-2 py-1 text-xs"
            onClick={onDismissPasteOptions}
          >
            Dismiss
          </button>
        </div>
      )}
      {final && (
        <div className="rounded-md border px-3 py-2 text-sm">
          This presentation is marked final.
        </div>
      )}
    </>
  );
}

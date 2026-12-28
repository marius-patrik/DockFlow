import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bold,
  Circle,
  ClipboardPaste,
  Copy,
  Diamond,
  Download,
  EyeOff,
  ImagePlus,
  Italic,
  LayoutGrid,
  Minus,
  Paintbrush,
  Play,
  Plus,
  Presentation,
  Redo2,
  Save,
  Scissors,
  Square,
  Star,
  Table,
  Trash2,
  Triangle,
  Type,
  Underline,
  Undo2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelLoading, SignInRequired } from '@/components/PanelStates';
import { loadLocalSlideDeck } from '@/components/slide/load-local-slide-deck';
import { persistSlideDeck } from '@/components/slide/persist-slide-deck';
import { pasteModeLabel, SlideClipboardPane } from '@/components/slide/SlideClipboardPane';
import { type DrawState, IDLE_DRAW } from '@/components/slide/SlideDrawSection';
import {
  loadEditingPrefs,
  type SlideEditingPrefs,
  saveEditingPrefs,
} from '@/components/slide/SlideEditingSection';
import { type DrawTableState, IDLE_DRAW_TABLE } from '@/components/slide/SlideInsertSection';
import { SlideInspector } from '@/components/slide/SlideInspector';
import { SlideShapeView } from '@/components/slide/SlideShapeView';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import { useOmnibarContribution } from '@/lib/omnibar';
import { animationTags, clickStepCount, shapePlayback } from '@/lib/slide-animations';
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
  shapeToSvgPicture,
  slidesPayload,
} from '@/lib/slide-clipboard';
import { resolveHeaderFooter } from '@/lib/slide-comments-text';
import { backgroundCss, visibleSlideShapes } from '@/lib/slide-design';
import { groupMemberIds, makeGalleryShape } from '@/lib/slide-drawing';
import {
  autoCorrectText,
  autoFormatLine,
  autoFormatText,
  detectHyperlink,
  type SlideTextMatch,
  selectAllShapeIds,
  selectObjectIds,
  smartPasteSpacing,
} from '@/lib/slide-editing';
import { shouldOfferRecovery } from '@/lib/slide-file';
import { stepFontSize } from '@/lib/slide-font';
import { actionVerdict, resolveLink } from '@/lib/slide-illustrations';
import {
  type InkPoint,
  isInk,
  lassoSelectIds,
  makeInkShape,
  moveInk,
  pointErase,
  replayPointsAt,
  resizeInk,
  rulerSnap,
  strokeEraseIds,
} from '@/lib/slide-ink';
import { drawnTableShape, eraseNearestDivider } from '@/lib/slide-insert';
import {
  applyLayoutToSlide,
  createSlideFromLayout,
  resetSlideToLayout,
  SLIDE_LAYOUTS,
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
  deleteSlides,
  duplicateShape,
  duplicateSlide,
  makeChartShape,
  makeTableShape,
} from '@/lib/slide-operations';
import { shiftListLevels } from '@/lib/slide-paragraph';
import {
  captionText,
  formatShowClock,
  jumpToSlideNumber,
  keepShowInk,
  normalizeShowSettings,
  presenterModel,
  rehearseKeep,
  showKeyAction,
  showSequence,
  type ShowInkStroke,
} from '@/lib/slide-show';
import { createDeckFromTemplate, SLIDE_TEMPLATES } from '@/lib/slide-templates';
import {
  paintTransition,
  transitionPlan,
  transitionSound,
  transitionSummary,
} from '@/lib/slide-transitions';
import { useToolbarContributions } from '@/lib/toolbar';
import { useToolbarFocus } from '@/lib/toolbar-focus';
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
  const [showTool, setShowTool] = useState<'arrow' | 'pen' | 'highlighter' | 'laser' | 'eraser'>('arrow');
  const [showInk, setShowInk] = useState<ShowInkStroke[]>([]);
  const [showPaused, setShowPaused] = useState(false);
  const [showAllSlides, setShowAllSlides] = useState(false);
  const [showZoom, setShowZoom] = useState(false);
  const [pointerHidden, setPointerHidden] = useState(false);
  const [typedNumber, setTypedNumber] = useState('');
  const [rehearsing, setRehearsing] = useState(false);
  const [showElapsed, setShowElapsed] = useState(0);
  const showStartedRef = useRef(0);
  const rehearseRef = useRef<{ timings: Record<number, number>; slideStarted: number }>({ timings: {}, slideStarted: 0 });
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
  const [defaultPasteMode, setDefaultPasteMode] = useState<PasteMode>(() => {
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
  const [liveStroke, setLiveStroke] = useState<InkPoint[]>([]);
  const strokeStartRef = useRef(0);
  const drawDragRef = useRef<{ x: number; y: number } | null>(null);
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
  const clickSteps = useMemo(() => clickStepCount(slide), [slide]);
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
    [presentStep, clickSteps, visibleIndexes, slideIndex, zoomReturn, showSettings.loop, showSettings.type],
  );

  const endShow = useCallback(() => {
    if (rehearsing) {
      const timings = {
        ...rehearseRef.current.timings,
        [slideIndex]: Date.now() - rehearseRef.current.slideStarted,
      };
      if (window.confirm('Keep rehearsed timings?')) {
        mutate(rehearseKeep(deckRef.current, { timings, totalMs: Date.now() - showStartedRef.current }));
      }
      setRehearsing(false);
    } else if (showInk.length && window.confirm('Keep ink annotations?')) {
      mutate(keepShowInk(deckRef.current, showInk));
    }
    setShowInk([]);
    setPresenting(false);
    setBlankScreen(null);
  }, [rehearsing, showInk, slideIndex, mutate]);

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

  const followLink = useCallback(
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
    if (!presenting || showPaused || !showSettings.useTimings || showSettings.advanceMode !== 'timings' || slide.transition.advanceAfterMs <= 0) return;
    const timer = setTimeout(() => presentAdvance(1), slide.transition.advanceAfterMs);
    return () => clearTimeout(timer);
  }, [presenting, slide, presentAdvance, showPaused, showSettings.useTimings, showSettings.advanceMode]);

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
        osc.loop = slide.transition.soundLoop;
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
        if (/^[0-9]$/.test(e.key)) { setTypedNumber((v) => v + e.key); return; }
        if (e.key === 'Enter' && typedNumber) {
          const target = jumpToSlideNumber(deck, typedNumber);
          if (target !== null) { setSlideIndex(target); setPresentStep(0); }
          setTypedNumber('');
          return;
        }
        const action = showKeyAction(e.key, e.ctrlKey || e.metaKey);
        if (showSettings.type === 'kiosk' && action !== 'end') return;
        if (action === 'next') { if (rehearsing) { rehearseRef.current.timings[slideIndex] = Date.now() - rehearseRef.current.slideStarted; rehearseRef.current.slideStarted = Date.now(); } presentAdvance(1); }
        else if (action === 'previous') presentAdvance(-1);
        else if (action === 'first') { setSlideIndex(visibleIndexes[0]); setPresentStep(0); }
        else if (action === 'last') { setSlideIndex(visibleIndexes[visibleIndexes.length - 1]); setPresentStep(99); }
        else if (action === 'black') setBlankScreen(blankScreen === 'black' ? null : 'black');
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
          label: selected.name || selected.kind,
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
              id: 'slide.shape.underline',
              label: 'Underline',
              icon: Underline,
              checked: selected.underline,
              onSelect: () => mutateShape(selected.id, { underline: !selected.underline }),
            },
            {
              id: 'slide.shape.duplicate',
              label: 'Duplicate shape',
              icon: Copy,
              onSelect: () => {
                const copy = duplicateShape(selected);
                mutateSlide((s) => ({ ...s, shapes: [...s.shapes, copy] }));
                setSelectedId(copy.id);
              },
            },
            {
              id: 'slide.shape.copy',
              label: 'Copy shape',
              icon: Copy,
              shortcut: '⌘C',
              onSelect: copySelection,
            },
            {
              id: 'slide.shape.cut',
              label: 'Cut shape',
              icon: Scissors,
              shortcut: '⌘X',
              onSelect: cutSelection,
            },
            {
              id: 'slide.shape.copy-picture',
              label: 'Copy as picture',
              icon: ClipboardPaste,
              onSelect: () => {
                const picture = shapeToSvgPicture(selected);
                copyPayload(shapesPayload([picture], deckRef.current.theme));
                toast.add({ title: 'Picture copied — paste it anywhere in the deck' });
              },
            },
            {
              id: 'slide.shape.format-painter',
              label: painter?.locked ? 'Format Painter (locked)' : 'Format Painter',
              icon: Paintbrush,
              checked: Boolean(painter),
              onSelect: () =>
                setPainter(painter ? null : { paint: captureFormat(selected), locked: false }),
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
            mutate(blankDeck(), false);
            historyRef.current = { past: [], future: [] };
            setDeckId(null);
            setSlideIndex(0);
          },
        },
        {
          id: 'slide.new-from-template',
          label: 'New from template',
          icon: LayoutGrid,
          submenu: SLIDE_TEMPLATES.map((template) => ({
            id: `slide.template.${template.id}`,
            label: `${template.category}: ${template.label}`,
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
          icon: Copy,
          onSelect: () => {
            void duplicateDeck
              .mutateAsync({ deck: deckRef.current })
              .then((row) => {
                void queryClient.invalidateQueries({
                  queryKey: trpc.presentations.list.queryKey(),
                });
                toast.add({ title: `Saved copy “${row.name}”` });
              })
              .catch((error) =>
                toast.add({ title: 'Save a copy failed', description: String(error) }),
              );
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
      edit: [
        { id: 'edit.undo', label: 'Undo', icon: Undo2, shortcut: '⌘Z', onSelect: undo },
        { id: 'edit.redo', label: 'Redo', icon: Redo2, shortcut: '⌘⇧Z', onSelect: redo },
        {
          id: 'edit.repeat',
          label: repeatAction ? `Repeat ${repeatAction.label}` : 'Repeat',
          shortcut: 'F4',
          onSelect: repeatLast,
        },
        {
          id: 'edit.find',
          label: 'Find…',
          shortcut: '⌘F',
          separatorBefore: true,
          onSelect: () => document.getElementById('slide-find-input')?.focus(),
        },
        {
          id: 'edit.replace',
          label: 'Replace…',
          shortcut: '⌘H',
          onSelect: () => document.getElementById('slide-replace-input')?.focus(),
        },
        {
          id: 'edit.select-all',
          label: 'Select All',
          shortcut: '⌘A',
          onSelect: () => selectShapes(selectAllShapeIds(slide)),
        },
        {
          id: 'edit.select-objects',
          label: 'Select Objects',
          onSelect: () => selectShapes(selectObjectIds(slide)),
        },
        {
          id: 'slide.cut',
          label: selected ? 'Cut shape' : 'Cut slide(s)',
          icon: Scissors,
          shortcut: '⌘X',
          separatorBefore: true,
          onSelect: cutSelection,
        },
        {
          id: 'slide.copy',
          label: selected ? 'Copy shape' : 'Copy slide(s)',
          icon: Copy,
          shortcut: '⌘C',
          onSelect: copySelection,
        },
        {
          id: 'slide.paste',
          label: 'Paste',
          icon: ClipboardPaste,
          shortcut: '⌘V',
          onSelect: pasteFromHistory,
        },
        {
          id: 'slide.paste-special',
          label: 'Paste Special',
          icon: ClipboardPaste,
          submenu: PASTE_MODES.map((mode) => ({
            id: `slide.paste-special.${mode}`,
            label: pasteModeLabel(mode),
            onSelect: () => {
              const payload = clipboardHistory[0];
              if (payload) doPaste(payload, mode);
              else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
            },
          })),
        },
        {
          id: 'slide.clipboard-pane',
          label: 'Clipboard pane',
          icon: ClipboardPaste,
          checked: clipboardOpen,
          onSelect: () => setClipboardOpen(!clipboardOpen),
        },
        {
          id: 'slide.format-painter',
          label: 'Format Painter',
          icon: Paintbrush,
          checked: Boolean(painter),
          onSelect: () => {
            if (painter) setPainter(null);
            else if (selected) setPainter({ paint: captureFormat(selected), locked: false });
            else toast.add({ title: 'Select a shape to copy its formatting' });
          },
        },
      ],
      view: [
        {
          id: 'slide.sorter',
          label: 'Slide sorter',
          icon: LayoutGrid,
          checked: sorter,
          onSelect: () => setSorter(!sorter),
        },
        {
          id: 'slide.grid',
          label: 'Gridlines',
          checked: showGrid,
          onSelect: () => setShowGrid(!showGrid),
        },
      ],
      panel: {
        label: t('slide.title', { defaultValue: 'Slide' }),
        items: [
          {
            id: 'slide.add-slide',
            label: 'New slide',
            icon: Plus,
            shortcut: '⌘M',
            submenu: SLIDE_LAYOUTS.map((layout) => ({
              id: `slide.add-slide.${layout.id}`,
              label: layout.label,
              onSelect: () => addSlide(layout.id),
            })),
          },
          {
            id: 'slide.add-text',
            label: 'Add text box',
            icon: Type,
            onSelect: () => insertKind('text'),
          },
          {
            id: 'slide.add-rect',
            label: 'Add rectangle',
            icon: Square,
            onSelect: () => insertKind('rect'),
          },
          {
            id: 'slide.add-ellipse',
            label: 'Add ellipse',
            icon: Circle,
            onSelect: () => insertKind('ellipse'),
          },
          {
            id: 'slide.add-triangle',
            label: 'Add triangle',
            icon: Triangle,
            onSelect: () => insertKind('triangle'),
          },
          {
            id: 'slide.add-diamond',
            label: 'Add diamond',
            icon: Diamond,
            onSelect: () => insertKind('diamond'),
          },
          {
            id: 'slide.add-star',
            label: 'Add star',
            icon: Star,
            onSelect: () => insertKind('star'),
          },
          {
            id: 'slide.add-line',
            label: 'Add line',
            icon: Minus,
            onSelect: () => insertKind('line'),
          },
          {
            id: 'slide.add-table',
            label: 'Insert table',
            icon: Table,
            onSelect: () => addShape(makeTableShape()),
          },
          {
            id: 'slide.add-chart',
            label: 'Insert chart',
            icon: BarChart3,
            onSelect: () => addShape(makeChartShape()),
          },
          {
            id: 'slide.reset-slide',
            label: 'Reset slide',
            icon: LayoutGrid,
            separatorBefore: true,
            onSelect: () => mutateSlide((s) => resetSlideToLayout(s, deckRef.current)),
          },
          {
            id: 'slide.delete-slide',
            label: 'Delete slide',
            icon: Trash2,
            destructive: true,
            onSelect: () => {
              mutate(deleteSlides(deckRef.current, [slideIndex]));
              setSlideIndex(Math.max(0, slideIndex - 1));
              setSelectedId(null);
            },
          },
          {
            id: 'slide.hide-slide',
            label: slide.hidden ? 'Unhide slide' : 'Hide slide',
            icon: EyeOff,
            separatorBefore: true,
            onSelect: () => mutateSlide((s) => ({ ...s, hidden: !s.hidden })),
          },
          {
            id: 'slide.present-current',
            label: 'Present from current slide',
            icon: Play,
            onSelect: () => startPresent(false),
          },
          {
            id: 'slide.present',
            label: 'Present from beginning',
            icon: Play,
            onSelect: () => startPresent(true),
          },
        ],
      },
    },
    actions: [
      { id: 'slide.add-slide', label: 'Add slide', icon: Plus, onSelect: () => addSlide() },
      { id: 'slide.present', label: 'Present', icon: Play, onSelect: () => startPresent(true) },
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
        label: `${slideIndex + 1} / ${deck.slides.length}${slide.hidden ? ' (hidden)' : ''}${dirty ? ' • unsaved' : ''}`,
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
    if (painter && mode === 'move') {
      mutateShape(shape.id, applyFormat(shape, painter.paint));
      if (!painter.locked) setPainter(null);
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
    historyRef.current.past.push(deckRef.current);
    historyRef.current.future = [];
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const footer = (index: number) => {
    const hf = resolveHeaderFooter(deck, index);
    const footerText = hf.footerText || (deck.showFooter ? deck.footerText : '');
    const dateText = hf.dateText || (deck.showDate ? new Date().toLocaleDateString('en-GB') : '');
    const numberText = hf.slideNumberText || (deck.showSlideNumber ? String(index + 1) : '');
    return (
      <>
        {footerText && (
          <div
            className="absolute bottom-[2%] left-[4%] text-xs"
            style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
          >
            {footerText}
          </div>
        )}
        {dateText && (
          <div
            className="absolute right-[8%] bottom-[2%] text-xs"
            style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
          >
            {dateText}
          </div>
        )}
        {numberText && (
          <div
            className="absolute right-[3%] bottom-[2%] text-xs"
            style={{ color: deck.theme.text, fontSize: 12 * fontScale }}
          >
            {numberText}
          </div>
        )}
      </>
    );
  };

  const renderSlide = (target: Slide, index: number, interactive: boolean) => {
    const tags = interactive && !presenting ? animationTags(target) : {};
    return (
      <div
        ref={interactive ? canvasRef : undefined}
        className="relative w-full shadow-lg"
        style={{
          aspectRatio: `${deck.widthIn} / ${deck.heightIn}`,
          ...backgroundCss(target.backgroundFill),
          backgroundImage:
            [
              interactive && showGrid
                ? 'linear-gradient(to right, rgba(128,128,128,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(128,128,128,0.18) 1px, transparent 1px)'
                : '',
              backgroundCss(target.backgroundFill).backgroundImage ?? '',
            ]
              .filter(Boolean)
              .join(', ') || undefined,
          backgroundSize: interactive && showGrid ? `${scale / 2}px ${scale / 2}px` : undefined,
          animation: (() => {
            const plan = transitionPlan(target.transition, {
              reducedMotion:
                deck.transitionReducedMotion ||
                (typeof window !== 'undefined' &&
                  window.matchMedia('(prefers-reduced-motion: reduce)').matches),
            });
            const active = presenting || (interactive && transitionPreviewNonce > 0);
            return active && plan.animation
              ? `${plan.animation} ${plan.durationMs}ms ease both`
              : undefined;
          })(),
        }}
        onPointerDown={
          interactive
            ? () => {
                setSelectedId(null);
                setEditingId(null);
              }
            : undefined
        }
      >
        <style>{transitionPlan(target.transition).keyframes}</style>
        {visibleSlideShapes(target).map((rawShape) => {
          const shape =
            interactive && draw.replayAtMs !== null && isInk(rawShape)
              ? { ...rawShape, inkPoints: replayPointsAt(rawShape, draw.replayAtMs) }
              : rawShape;
          const playback = presenting
            ? shapePlayback(target, shape, Math.min(presentStep, clickStepCount(target)), scale)
            : null;
          const revealed = !presenting || (playback?.visible ?? true);
          return (
            <SlideShapeView
              key={shape.id}
              shape={shape}
              deckWidthIn={deck.widthIn}
              deckHeightIn={deck.heightIn}
              fontScale={fontScale}
              accent={deck.theme.accent}
              selected={interactive && shape.id === selectedId}
              editing={interactive && editingId === shape.id}
              interactive={interactive}
              style={{
                opacity: revealed ? (playback?.dimmed ? 0.4 : undefined) : 0,
                animation: playback?.animation,
                ...(playback?.offsetPath ? { offsetPath: playback.offsetPath } : {}),
              }}
              onPointerDown={onPointerDown}
              onDoubleClick={(s) => setEditingId(s.id)}
              highlightQuery={interactive ? findQuery : undefined}
              spellcheck={editingPrefs.spellcheck}
              onTextChange={(s, text) => {
                // AutoCorrect/AutoFormat on word boundaries (slice 9, §2.6).
                let next = text;
                const patch: Partial<SlideShape> = {};
                if (/[\s.,;:!?)]$/.test(text)) {
                  next = autoCorrectText(next, editingPrefs).text;
                  if (editingPrefs.autoFormat) next = autoFormatText(next);
                  const firstLine = next.split('\n')[0] ?? '';
                  const formatted = autoFormatLine(firstLine);
                  if (
                    editingPrefs.autoFormat &&
                    formatted.listType !== 'none' &&
                    s.listType === 'none'
                  ) {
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
              onFollowLink={followLink}
              onEditEnd={() => setEditingId(null)}
            />
          );
        })}
        {presenting && (
          <style>
            {target.shapes
              .map(
                (sh) =>
                  shapePlayback(target, sh, Math.min(presentStep, clickStepCount(target)), scale)
                    .keyframes,
              )
              .join('')}
          </style>
        )}
        {interactive &&
          !presenting &&
          target.shapes.flatMap((sh) =>
            (tags[sh.id] ?? []).map((n, i) => (
              <span
                key={`${sh.id}-tag-${n}`}
                className="pointer-events-none absolute z-30 flex h-5 w-5 items-center justify-center rounded-full border bg-background text-[10px] font-medium"
                style={{
                  left: `${(sh.x / deck.widthIn) * 100}%`,
                  top: `${(sh.y / deck.heightIn) * 100}%`,
                  transform: `translate(${-50 + i * 110}%, -50%)`,
                }}
              >
                {n}
              </span>
            )),
          )}
        {footer(index)}
        {interactive && draw.tool && (
          <div
            className="absolute inset-0 z-20 cursor-crosshair touch-none"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (draw.stylusOnly && e.pointerType !== 'pen') return;
              e.currentTarget.setPointerCapture(e.pointerId);
              strokeStartRef.current = performance.now();
              const r = e.currentTarget.getBoundingClientRect();
              setLiveStroke([
                {
                  x: ((e.clientX - r.left) / r.width) * deck.widthIn,
                  y: ((e.clientY - r.top) / r.height) * deck.heightIn,
                  pressure: e.pressure || 0.5,
                  tiltX: e.tiltX ?? 0,
                  tiltY: e.tiltY ?? 0,
                  t: 0,
                },
              ]);
            }}
            onPointerMove={(e) => {
              if (!liveStroke.length) return;
              const r = e.currentTarget.getBoundingClientRect();
              const point: InkPoint = {
                x: ((e.clientX - r.left) / r.width) * deck.widthIn,
                y: ((e.clientY - r.top) / r.height) * deck.heightIn,
                pressure: e.pressure || 0.5,
                tiltX: e.tiltX ?? 0,
                tiltY: e.tiltY ?? 0,
                t: performance.now() - strokeStartRef.current,
              };
              if (draw.tool === 'stroke-eraser') {
                const ids = strokeEraseIds(slide.shapes, point.x, point.y);
                if (ids.length)
                  mutateSlide((sl) => ({
                    ...sl,
                    shapes: sl.shapes.filter((sh) => !ids.includes(sh.id)),
                  }));
              } else if (draw.tool === 'point-eraser') {
                mutateSlide((sl) => ({
                  ...sl,
                  shapes: sl.shapes.flatMap((sh) =>
                    isInk(sh) ? pointErase(sh, point.x, point.y) : [sh],
                  ),
                }));
              }
              setLiveStroke((prev) => [...prev, point]);
            }}
            onPointerUp={() => {
              const points = liveStroke;
              setLiveStroke([]);
              if (points.length < 2 || !draw.tool) return;
              if (draw.tool === 'lasso') {
                const ids = lassoSelectIds(slide.shapes, points);
                setSelectedIds(ids);
                setSelectedId(ids[0] ?? null);
              } else if (draw.tool === 'ruler') {
                const snapped = rulerSnap(points[0], points[points.length - 1]);
                addShape(makeInkShape([points[0], snapped.end], draw.pen));
                setDraw({
                  ...draw,
                  rulerReadout: `Ruler: ${snapped.angleDeg}°, ${snapped.lengthIn} in`,
                });
              } else if (
                draw.tool === 'pen' ||
                draw.tool === 'highlighter' ||
                draw.tool === 'pencil' ||
                draw.tool === 'freeform'
              ) {
                addShape(
                  makeInkShape(
                    points,
                    { ...draw.pen, tool: draw.tool === 'freeform' ? 'pen' : draw.tool },
                    draw.tool === 'freeform',
                  ),
                );
              }
            }}
          >
            {liveStroke.length > 1 && (
              <svg
                className="absolute inset-0 h-full w-full"
                viewBox={`0 0 ${deck.widthIn} ${deck.heightIn}`}
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <polyline
                  points={liveStroke.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                  fill="none"
                  stroke={draw.tool === 'lasso' ? 'var(--ring)' : draw.pen.color}
                  strokeWidth={(draw.tool === 'lasso' ? 1.5 : draw.pen.widthPt) / 72}
                  strokeDasharray={draw.tool === 'lasso' ? '0.08 0.05' : undefined}
                  strokeLinecap="round"
                  opacity={draw.pen.opacity}
                />
              </svg>
            )}
          </div>
        )}
        {interactive && drawTable.active && (
          <div
            className="absolute inset-0 z-20 cursor-crosshair"
            onPointerDown={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              const fx = (e.clientX - r.left) / r.width;
              const fy = (e.clientY - r.top) / r.height;
              if (!drawTable.rect) {
                drawDragRef.current = { x: fx * deck.widthIn, y: fy * deck.heightIn };
                return;
              }
              const rect = drawTable.rect;
              const relX = (fx * deck.widthIn - rect.x) / rect.w;
              const relY = (fy * deck.heightIn - rect.y) / rect.h;
              if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return;
              // Nearer to a vertical edge fraction adds a column divider.
              const nearestCol = Math.min(
                ...[0, ...drawTable.colDividers, 1].map((d) => Math.abs(d - relX)),
              );
              const nearestRow = Math.min(
                ...[0, ...drawTable.rowDividers, 1].map((d) => Math.abs(d - relY)),
              );
              if (drawTable.eraser) {
                setDrawTable(
                  nearestCol < nearestRow
                    ? {
                        ...drawTable,
                        colDividers: eraseNearestDivider(drawTable.colDividers, relX),
                      }
                    : {
                        ...drawTable,
                        rowDividers: eraseNearestDivider(drawTable.rowDividers, relY),
                      },
                );
              } else if (nearestCol < nearestRow) {
                setDrawTable({ ...drawTable, colDividers: [...drawTable.colDividers, relX] });
              } else {
                setDrawTable({ ...drawTable, rowDividers: [...drawTable.rowDividers, relY] });
              }
            }}
            onPointerUp={(e) => {
              if (drawTable.rect || !drawDragRef.current) return;
              const r = e.currentTarget.getBoundingClientRect();
              const endX = ((e.clientX - r.left) / r.width) * deck.widthIn;
              const endY = ((e.clientY - r.top) / r.height) * deck.heightIn;
              const start = drawDragRef.current;
              drawDragRef.current = null;
              const rect = {
                x: Math.min(start.x, endX),
                y: Math.min(start.y, endY),
                w: Math.max(0.5, Math.abs(endX - start.x)),
                h: Math.max(0.4, Math.abs(endY - start.y)),
              };
              setDrawTable({ ...drawTable, rect });
            }}
          >
            {drawTable.rect && (
              <div
                className="absolute border-2 border-[var(--ring)]"
                style={{
                  left: `${(drawTable.rect.x / deck.widthIn) * 100}%`,
                  top: `${(drawTable.rect.y / deck.heightIn) * 100}%`,
                  width: `${(drawTable.rect.w / deck.widthIn) * 100}%`,
                  height: `${(drawTable.rect.h / deck.heightIn) * 100}%`,
                }}
              >
                {drawTable.colDividers.map((d) => (
                  <div
                    key={`c${d}`}
                    className="absolute top-0 h-full w-px bg-[var(--ring)]"
                    style={{ left: `${d * 100}%` }}
                  />
                ))}
                {drawTable.rowDividers.map((d) => (
                  <div
                    key={`r${d}`}
                    className="absolute left-0 h-px w-full bg-[var(--ring)]"
                    style={{ top: `${d * 100}%` }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const thumbnail = (s: Slide, i: number) => (
    <button
      key={s.id}
      type="button"
      draggable
      aria-pressed={selectedSlides.includes(i)}
      className={`rounded-md border p-1 text-left ${i === slideIndex || selectedSlides.includes(i) ? 'border-[var(--ring)]' : ''} ${selectedSlides.includes(i) ? 'bg-accent/60' : ''} ${s.hidden ? 'opacity-50' : ''}`}
      onClick={(e) => {
        setSelectedId(null);
        if (transitionPainter && i !== transitionPainter.from) {
          mutate(paintTransition(deck, transitionPainter.from, i));
          if (!transitionPainter.locked) setTransitionPainter(null);
          setSlideIndex(i);
          return;
        }
        if (e.shiftKey) {
          const from = Math.min(slideIndex, i);
          const to = Math.max(slideIndex, i);
          setSelectedSlides(Array.from({ length: to - from + 1 }, (_, k) => from + k));
        } else if (e.ctrlKey || e.metaKey) {
          setSelectedSlides((prev) =>
            prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i].sort((a, b) => a - b),
          );
          setSlideIndex(i);
        } else {
          setSelectedSlides([]);
          setSlideIndex(i);
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        if (!selectedSlides.includes(i)) setSelectedSlides([i]);
        setSlideIndex(i);
        setSelectedId(null);
        setClipboardOpen(true);
      }}
      onDragStart={() => {
        dragSlideRef.current = i;
        if (!selectedSlides.includes(i)) setSelectedSlides([i]);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => {
        const from = dragSlideRef.current;
        dragSlideRef.current = null;
        if (from === null) return;
        const indexes = selectedSlides.includes(from) ? selectedSlides : [from];
        mutate(moveSlides(deck, indexes, i));
        setSlideIndex(i);
        setSelectedSlides([]);
      }}
    >
      <div
        className="relative w-full overflow-hidden"
        style={{
          aspectRatio: `${deck.widthIn}/${deck.heightIn}`,
          ...backgroundCss(s.backgroundFill),
        }}
      >
        {visibleSlideShapes(s)
          .slice(0, 8)
          .map((sh) => (
            <div
              key={sh.id}
              className="absolute overflow-hidden text-[6px]"
              style={{
                left: `${(sh.x / deck.widthIn) * 100}%`,
                top: `${(sh.y / deck.heightIn) * 100}%`,
                width: `${(sh.w / deck.widthIn) * 100}%`,
                height: `${(sh.h / deck.heightIn) * 100}%`,
                background:
                  sh.kind === 'text' || sh.kind === 'table' || sh.kind === 'chart'
                    ? 'transparent'
                    : sh.fill,
                color: sh.color,
              }}
            >
              {sh.text}
            </div>
          ))}
      </div>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {i + 1}
        {s.transition.kind !== 'none' && <Star className="h-3 w-3" aria-label="Has transition" />}
        {sorter && s.transition.kind !== 'none' && (
          <span className="truncate">{transitionSummary(s.transition)}</span>
        )}
        {s.hidden && <EyeOff className="h-3 w-3" aria-label="Hidden slide" />}
      </span>
    </button>
  );

  if (presenting) {
    const presenter = presenterModel(deck, slideIndex);
    const captions = captionText(deck, slideIndex);
    const toolButton = (tool: typeof showTool, label: string) => (
      <button key={tool} type="button" aria-pressed={showTool === tool}
        className={`rounded border px-2 py-1 text-xs ${showTool === tool ? 'bg-accent' : ''}`}
        onClick={(e) => { e.stopPropagation(); setShowTool(tool); }}>{label}</button>
    );
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: present-mode click advances; keys handled globally
      // biome-ignore lint/a11y/useKeyWithClickEvents: arrow keys handled globally
      <div
        className="flex h-full flex-col p-4"
        style={{ background: blankScreen ?? '#000000', cursor: pointerHidden ? 'none' : undefined }}
        onClick={(e) => {
          if (e.ctrlKey) { setShowTool('laser'); return; }
          if (!blankScreen && showTool === 'arrow' && slide.transition.advanceOnClick) presentAdvance(1);
        }}
        onWheel={(e) => { if (Math.abs(e.deltaY) > 40) presentAdvance(e.deltaY > 0 ? 1 : -1); }}
        onTouchStart={(e) => { touchRef.current = e.touches[0]?.clientX ?? null; }}
        onTouchEnd={(e) => {
          const start = touchRef.current; touchRef.current = null;
          const end = e.changedTouches[0]?.clientX ?? start;
          if (start !== null && end !== null && Math.abs(end - start) > 50) presentAdvance(end < start ? 1 : -1);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div aria-live="polite" className="sr-only">
          Slide {presenter.position} of {presenter.total}: {presenter.title}
        </div>
        {!blankScreen && (
          <div className={`flex min-h-0 flex-1 gap-4 ${showSettings.presenterView ? '' : 'items-center justify-center'}`}>
            <div key={slide.id} className="relative w-full max-w-[1600px] self-center"
              style={showZoom ? { transform: 'scale(1.6)', transformOrigin: 'center' } : undefined}
              onPointerDown={(e) => {
                if (showTool !== 'pen' && showTool !== 'highlighter' && showTool !== 'eraser') return;
                const r = e.currentTarget.getBoundingClientRect();
                const point = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
                if (showTool === 'eraser') {
                  setShowInk((ink) => ink.filter((stroke) => stroke.slideIndex !== slideIndex ||
                    !stroke.points.some((pt) => Math.hypot(pt.x - point.x, pt.y - point.y) < 0.05)));
                  return;
                }
                inkStrokeRef.current = { slideIndex, tool: showTool, color: showTool === 'pen' ? '#ef4444' : '#facc15', points: [point] };
              }}
              onPointerMove={(e) => {
                if (!inkStrokeRef.current) return;
                const r = e.currentTarget.getBoundingClientRect();
                inkStrokeRef.current.points.push({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
                setShowInk((ink) => [...ink.filter((x) => x !== inkStrokeRef.current), inkStrokeRef.current as ShowInkStroke]);
              }}
              onPointerUp={() => { inkStrokeRef.current = null; }}
            >
              {renderSlide(slide, slideIndex, false)}
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {showInk.filter((stroke) => stroke.slideIndex === slideIndex).map((stroke, i) => (
                  <polyline key={i} fill="none" stroke={stroke.color}
                    strokeWidth={stroke.tool === 'pen' ? 0.4 : 1.2} strokeOpacity={stroke.tool === 'pen' ? 1 : 0.5}
                    points={stroke.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(' ')} />
                ))}
              </svg>
              {captions && (
                <div className={`absolute inset-x-0 ${showSettings.captionPosition === 'top' ? 'top-2' : 'bottom-2'} mx-auto w-fit max-w-[90%] rounded bg-black/80 px-3 py-1 text-center text-white ${showSettings.captionFontSize === 'large' ? 'text-2xl' : showSettings.captionFontSize === 'small' ? 'text-sm' : 'text-lg'}`}>
                  {captions}
                </div>
              )}
            </div>
            {showSettings.presenterView && (
              <aside className="flex w-72 shrink-0 flex-col gap-3 overflow-y-auto rounded bg-neutral-900 p-3 text-white">
                <div className="text-sm">{formatShowClock(showElapsed)} · {new Date().toLocaleTimeString()} · {presenter.position}/{presenter.total}</div>
                {presenter.nextIndex !== null && (
                  <div><div className="mb-1 text-xs opacity-70">Next</div>
                    {renderSlide(deck.slides[presenter.nextIndex], presenter.nextIndex, false)}</div>
                )}
                <div className="whitespace-pre-wrap text-sm">{presenter.notes || 'No notes'}</div>
                <button type="button" className="rounded border px-2 py-1 text-xs" onClick={(e) => { e.stopPropagation(); setShowAllSlides((v) => !v); }}>See all slides</button>
                {showAllSlides && (
                  <div className="grid grid-cols-3 gap-1">
                    {presenter.sequence.map((i) => (
                      <button key={i} type="button" className="rounded border p-1 text-xs"
                        onClick={(e) => { e.stopPropagation(); setSlideIndex(i); setPresentStep(0); setShowAllSlides(false); }}>{i + 1}</button>
                    ))}
                  </div>
                )}
              </aside>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1 pt-2 text-white" onClick={(e) => e.stopPropagation()}>
          {toolButton('arrow', 'Arrow')}{toolButton('pen', 'Pen')}{toolButton('highlighter', 'Highlighter')}
          {toolButton('laser', 'Laser')}{toolButton('eraser', 'Eraser')}
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => setBlankScreen(blankScreen === 'black' ? null : 'black')}>Black</button>
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => setBlankScreen(blankScreen === 'white' ? null : 'white')}>White</button>
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => setShowPaused((v) => !v)}>{showPaused ? 'Resume' : 'Pause'}</button>
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => setShowZoom((v) => !v)}>Zoom</button>
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => presentAdvance(-1)}>Previous</button>
          <button type="button" className="rounded border px-2 py-1 text-xs" onClick={() => presentAdvance(1)}>Next</button>
          <span className="text-xs">{rehearsing ? `Rehearsing ${formatShowClock(showElapsed)}` : `${presenter.position}/${presenter.total}`}{typedNumber ? ` · go to ${typedNumber}` : ''}</span>
          <button type="button" className="ml-auto rounded border px-2 py-1 text-xs" onClick={endShow}>End show</button>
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
      {clipboardOpen && (
        <SlideClipboardPane
          history={clipboardHistory}
          defaultMode={defaultPasteMode}
          painterArmed={Boolean(painter)}
          painterLocked={Boolean(painter?.locked)}
          onPaste={doPaste}
          onPasteAll={() => {
            let next = deckRef.current;
            let index = slideIndex;
            for (const payload of [...clipboardHistory].reverse()) {
              const result = pastePayload(next, index, payload, defaultPasteMode);
              next = result.deck;
              index = result.slideIndex;
            }
            mutate(next);
            setSlideIndex(index);
          }}
          onClear={() => setClipboardHistory([])}
          onRemove={(index) =>
            setClipboardHistory((history) => history.filter((_, i) => i !== index))
          }
          onDefaultMode={(mode) => {
            setDefaultPasteMode(mode);
            localStorage.setItem(PASTE_MODE_KEY, mode);
          }}
          onPainter={(lock) => {
            if (painter && !lock) setPainter(null);
            else if (selected) setPainter({ paint: captureFormat(selected), locked: lock });
            else toast.add({ title: 'Select a shape to copy its formatting' });
          }}
          onClose={() => setClipboardOpen(false)}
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
        {recovery && (
          <div className="flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm">
            <span className="flex-1">AutoRecover found a newer unsaved version.</span>
            <button
              type="button"
              className="rounded border px-2 py-1"
              onClick={() => {
                mutate(recovery, false);
                setRecovery(null);
                setDirty(true);
              }}
            >
              Restore
            </button>
            <button
              type="button"
              className="rounded border px-2 py-1"
              onClick={() => {
                localStorage.removeItem(RECOVERY_KEY);
                setRecovery(null);
              }}
            >
              Discard
            </button>
          </div>
        )}
        {pasteOptions && (
          <div className="flex flex-wrap items-center gap-1 rounded-md border bg-background px-3 py-2 text-xs">
            <span className="mr-1 text-muted-foreground">Paste options:</span>
            {PASTE_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className="rounded border px-2 py-0.5"
                onClick={() => {
                  // Re-paste in the chosen mode instead of the last paste.
                  undo();
                  doPaste(pasteOptions, mode);
                }}
              >
                {pasteModeLabel(mode)}
              </button>
            ))}
            <button
              type="button"
              className="ml-auto rounded border px-2 py-0.5"
              onClick={() => setPasteOptions(null)}
            >
              Dismiss
            </button>
          </div>
        )}
        {deck.final && (
          <div className="rounded-md border bg-background px-3 py-2 text-sm">
            Marked as final — this presentation is read-only.
          </div>
        )}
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
        onRehearse={() => { setRehearsing(true); startPresent(true); }}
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
const LOCAL_KEY = 'dockflow-slide-deck';
function loadLocal(): SlideDeck {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return slideDeckSchema.parse(JSON.parse(raw));
  } catch {
    /* fresh deck */
  return blankDeck();
  const [deck, setDeck] = useState<SlideDeck>(loadLocal);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
      localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
import { ImagePlus } from 'lucide-react';
import { SlideCanvas } from '@/components/slide/SlideCanvas';
import { SlideClipboardPane } from '@/components/slide/SlideClipboardPane';
import { SlidePanelBanners } from '@/components/slide/SlidePanelBanners';
import { SlideThumbnail } from '@/components/slide/SlideThumbnail';
import { useSlideClipboard } from '@/components/slide/use-slide-clipboard';
import { useSlideContributions } from '@/components/slide/use-slide-contributions';
import { useSlideKeybindings } from '@/components/slide/use-slide-keybindings';
import { applyFormat, captureFormat, moveSlides } from '@/lib/slide-clipboard';
import { drawnTableShape } from '@/lib/slide-insert';
  applyThemeToDeck,
  SLIDE_THEMES,
  visibleSlideIndexes,
import { createDeckFromTemplate } from '@/lib/slide-templates';
  const visibleIndexes = useMemo(() => visibleSlideIndexes(deck), [deck]);
  const clickSteps = useMemo(
    () =>
      slide.shapes.filter((s) => s.animation.effect !== 'none' && s.animation.start === 'on-click')
        .length,
    [slide],
        setPresenting(false);
    [presentStep, clickSteps, visibleIndexes, slideIndex],
      setPresentStep(0);
    [visibleIndexes, slide.hidden, slideIndex],
    if (!presenting || slide.transition.advanceAfterMs <= 0) return;
  }, [presenting, slide, presentAdvance]);
  const clipboard = useSlideClipboard({
    deckRef,
    selectedId,
    selectedSlides,
    setSlideIndex,
    setSelectedId,
    setSelectedSlides,
    addShape,
  useSlideKeybindings({
    setBlankScreen,
    setPresenting,
    setSlideIndex,
    setPresentStep,
    setSelectedId,
    painterArmed: Boolean(clipboard.painter),
    clearPainter: () => clipboard.setPainter(null),
    copySelection: clipboard.copySelection,
    cutSelection: clipboard.cutSelection,
    pasteFromHistory: clipboard.pasteFromHistory,
    hasClipboardHistory: clipboard.clipboardHistory.length > 0,
    canRedo: historyRef.current.future.length > 0,
    setSelectedIds,
    setSelectedSlides,
  useSlideContributions({
    dirty,
    showGrid,
    presentations: list.data ?? [],
    openDeck,
    setSelectedId,
    setSlideIndex,
    setSorter,
    setShowGrid,
    insertKind,
    addShape,
    doExport,
    newPresentation: () => {
      mutate(blankDeck(), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
    newFromTemplate: (templateId) => {
      mutate(createDeckFromTemplate(templateId), false);
      historyRef.current = { past: [], future: [] };
      setDeckId(null);
      setSlideIndex(0);
    saveCopy: () => {
      void duplicateDeck
        .mutateAsync({ deck: deckRef.current })
        .then((row) => {
          void queryClient.invalidateQueries({
            queryKey: trpc.presentations.list.queryKey(),
          toast.add({ title: `Saved copy \u201c${row.name}\u201d` });
        })
        .catch((error) => toast.add({ title: 'Save a copy failed', description: String(error) }));
    importPptx: () => fileRef.current?.click(),
    repeatLabel: repeatAction?.label ?? '',
    selectShapes,
    copySelection: clipboard.copySelection,
    cutSelection: clipboard.cutSelection,
    pasteFromHistory: clipboard.pasteFromHistory,
    pasteSpecial: (mode) => {
      const payload = clipboard.clipboardHistory[0];
      if (payload) clipboard.doPaste(payload, mode);
      else toast.add({ title: 'Clipboard is empty — copy a shape or slide first' });
    copyPayload: clipboard.copyPayload,
    clipboardOpen: clipboard.clipboardOpen,
    setClipboardOpen: clipboard.setClipboardOpen,
    painter: clipboard.painter,
    setPainter: clipboard.setPainter,
    if (clipboard.painter && mode === 'move') {
      mutateShape(shape.id, applyFormat(shape, clipboard.painter.paint));
      if (!clipboard.painter.locked) clipboard.setPainter(null);
                          ? { x: snap(drag.orig.x + dx), y: snap(drag.orig.y + dy) }
                            : {
                                w: Math.max(0.2, snap(drag.orig.w + dx)),
                                h: Math.max(0.15, snap(drag.orig.h + dy)),
                              }),
    historyRef.current.past.push({ deck: deckRef.current, label: 'Move shape' });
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
        setSelectedIds([]);
        setEditingId(null);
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
          const link = detectHyperlink(next);
          if (link && !s.hyperlink) patch.hyperlink = link;
        mutateShape(s.id, { ...patch, text: next });
      onShapePatch={(s, patch) => mutateShape(s.id, patch)}
      onEditEnd={() => setEditingId(null)}
    />
    <SlideThumbnail
      deck={deck}
      slide={s}
      index={i}
      active={i === slideIndex}
      multiSelected={selectedSlides.includes(i)}
      dragSlideRef={dragSlideRef}
      onSelect={(index, e) => {
          const from = Math.min(slideIndex, index);
          const to = Math.max(slideIndex, index);
            prev.includes(index)
              ? prev.filter((x) => x !== index)
              : [...prev, index].sort((a, b) => a - b),
          setSlideIndex(index);
          setSlideIndex(index);
      onContextMenu={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
        setSlideIndex(index);
        clipboard.setClipboardOpen(true);
      onDragStartSlide={(index) => {
        if (!selectedSlides.includes(index)) setSelectedSlides([index]);
      onDropSlide={(to) => {
        mutate(moveSlides(deck, indexes, to));
        setSlideIndex(to);
    />
        className="flex h-full items-center justify-center p-4"
        style={{ background: blankScreen ?? '#000000' }}
        onClick={() => {
          if (!blankScreen && slide.transition.advanceOnClick) presentAdvance(1);
          <div key={slide.id} className="w-full max-w-[1600px]">
            {renderSlide(slide, slideIndex, false)}
      {clipboard.clipboardOpen && (
          history={clipboard.clipboardHistory}
          defaultMode={clipboard.defaultPasteMode}
          painterArmed={Boolean(clipboard.painter)}
          painterLocked={Boolean(clipboard.painter?.locked)}
          onPaste={clipboard.doPaste}
          onPasteAll={clipboard.pasteAll}
          onClear={() => clipboard.setClipboardHistory([])}
            clipboard.setClipboardHistory((history) => history.filter((_, i) => i !== index))
          onDefaultMode={clipboard.setDefaultPasteMode}
            if (clipboard.painter && !lock) clipboard.setPainter(null);
            else if (selected)
              clipboard.setPainter({ paint: captureFormat(selected), locked: lock });
          onClose={() => clipboard.setClipboardOpen(false)}
        <SlidePanelBanners
          recovery={recovery}
          onRestoreRecovery={() => {
            if (recovery) mutate(recovery, false);
            setRecovery(null);
            setDirty(true);
          onDiscardRecovery={() => {
            localStorage.removeItem(RECOVERY_KEY);
            setRecovery(null);
          pasteOptions={clipboard.pasteOptions}
          onPasteOption={(mode) => {
            // Re-paste in the chosen mode instead of the last paste.
            if (!clipboard.pasteOptions) return;
            undo();
            clipboard.doPaste(clipboard.pasteOptions, mode);
          onDismissPasteOptions={() => clipboard.setPasteOptions(null)}
          final={deck.final}
            <div className="mx-auto w-full" style={{ maxWidth: `${zoom * 100}%` }}>
        onApplyTheme={(name) => {
          const theme = SLIDE_THEMES.find((th) => th.name === name);
          if (theme) mutate(applyThemeToDeck(deck, theme));
        onBackgroundToAll={() =>
            slides: deck.slides.map((s) => ({ ...s, background: slide.background })),
          })
        onTransitionToAll={() =>
            slides: deck.slides.map((s) => ({ ...s, transition: slide.transition })),
          })

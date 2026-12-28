import {
  makeSlideShape,
  type SlideDeck,
  type SlideShowSettings,
  slideShowSettingsSchema,
} from './slide-model';

/** Slide Show engine (slice 18, §8): setup, custom shows, sequence,
 * navigation, rehearse timings, presenter model, pointer ink. */

export function normalizeShowSettings(
  raw: Partial<SlideShowSettings> | undefined,
): SlideShowSettings {
  const parsed = slideShowSettingsSchema.safeParse(raw ?? {});
  const s = parsed.success ? parsed.data : slideShowSettingsSchema.parse({});
  if (s.type === 'kiosk') s.loop = true;
  if (s.rangeTo < s.rangeFrom) s.rangeTo = s.rangeFrom;
  return s;
}

export function showCatalogue() {
  return {
    types: ['speaker', 'individual', 'kiosk'],
    slidesModes: ['all', 'range', 'custom'],
    advanceModes: ['manual', 'timings'],
    captionPositions: ['bottom', 'top', 'below'],
    captionFontSizes: ['small', 'medium', 'large'],
    resolutions: ['auto', '1920x1080', '1280x720', '1024x768'],
    pointerTools: ['arrow', 'pen', 'highlighter', 'laser', 'eraser'],
  };
}

/** Ordered slide indexes the show plays; hidden excluded. */
export function showSequence(deck: SlideDeck): number[] {
  const s = normalizeShowSettings(deck.showSettings);
  let indexes = deck.slides.map((_, i) => i);
  if (s.slidesMode === 'range')
    indexes = indexes.filter((i) => i + 1 >= s.rangeFrom && i + 1 <= s.rangeTo);
  else if (s.slidesMode === 'custom') {
    const show = deck.customShows.find((c) => c.name === s.customShowName);
    if (show)
      indexes = show.slideIds
        .map((id) => deck.slides.findIndex((sl) => sl.id === id))
        .filter((i) => i >= 0);
  }
  const visible = indexes.filter((i) => !deck!.slides[i]!.hidden);
  return visible.length ? visible : indexes.slice(0, 1);
}

export function createCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  const clean = name.trim() || 'Custom show';
  const valid = slideIds.filter((id) => deck.slides.some((s) => s.id === id));
  return {
    ...deck,
    customShows: [
      ...deck.customShows.filter((c) => c.name !== clean),
      { name: clean, slideIds: valid },
    ].slice(0, 50),
  };
}

export function editCustomShow(deck: SlideDeck, name: string, slideIds: string[]): SlideDeck {
  return createCustomShow(deck, name, slideIds);
}

export function copyCustomShow(deck: SlideDeck, name: string): SlideDeck {
  const show = deck.customShows.find((c) => c.name === name);
  if (!show) return deck;
  let copy = `${name} copy`;
  let n = 2;
  while (deck.customShows.some((c) => c.name === copy)) copy = `${name} copy ${n++}`;
  return {
    ...deck,
    customShows: [...deck.customShows, { name: copy, slideIds: [...show.slideIds] }],
  };
}

export function removeCustomShow(deck: SlideDeck, name: string): SlideDeck {
  return { ...deck, customShows: deck.customShows.filter((c) => c.name !== name) };
}

export type ShowNavAction =
  | 'next'
  | 'previous'
  | 'first'
  | 'last'
  | 'black'
  | 'white'
  | 'pause'
  | 'end'
  | 'pen'
  | 'arrow'
  | 'eraser'
  | 'hidePointer'
  | 'none';

/** Slideshow keyboard map (§8). Kiosk: only Esc ends, nav still works
 * via timings/clicks; keys other than Esc are ignored by caller. */
export function showKeyAction(key: string, ctrl = false): ShowNavAction {
  const k = key.toLowerCase();
  if (ctrl) {
    if (k === 'p') return 'pen';
    if (k === 'a') return 'arrow';
    if (k === 'e') return 'eraser';
    if (k === 'h' || k === 'u') return 'hidePointer';
    return 'none';
  }
  if (['arrowright', 'arrowdown', 'pagedown', ' ', 'enter', 'n'].includes(k)) return 'next';
  if (['arrowleft', 'arrowup', 'pageup', 'p'].includes(k)) return 'previous';
  if (k === 'home') return 'first';
  if (k === 'end') return 'last';
  if (k === 'b' || k === '.') return 'black';
  if (k === 'w' || k === ',') return 'white';
  if (k === 's' || k === '+') return 'pause';
  if (k === 'escape') return 'end';
  return 'none';
}

/** Typed number + Enter: hidden slides reachable by number. */
export function jumpToSlideNumber(deck: SlideDeck, typed: string): number | null {
  const n = Number.parseInt(typed, 10);
  if (!Number.isFinite(n) || n < 1 || n > deck.slides.length) return null;
  return n - 1;
}

export interface RehearseSession {
  /** Per-slide elapsed ms, keyed by slide index. */
  timings: Record<number, number>;
  totalMs: number;
}

export function rehearseKeep(deck: SlideDeck, session: RehearseSession): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) => {
      const ms = session.timings[i];
      if (ms === undefined) return slide;
      return {
        ...slide,
        transition: { ...slide.transition, advanceAfterMs: Math.round(ms) },
      };
    }),
    showSettings: { ...normalizeShowSettings(deck.showSettings), useTimings: true },
  };
}

export function clearTimings(deck: SlideDeck, slideIndex?: number): SlideDeck {
  return {
    ...deck,
    slides: deck.slides.map((slide, i) =>
      slideIndex === undefined || i === slideIndex
        ? { ...slide, transition: { ...slide.transition, advanceAfterMs: 0 } }
        : slide,
    ),
  };
}

export function presenterModel(deck: SlideDeck, slideIndex: number) {
  const sequence = showSequence(deck);
  const pos = sequence.indexOf(slideIndex);
  const nextIndex = pos >= 0 ? sequence[pos + 1] : undefined;
  const slide = deck.slides[slideIndex];
  return {
    slideIndex,
    position: pos + 1,
    total: sequence.length,
    nextIndex: nextIndex ?? null,
    notes: slide?.notes ?? '',
    title: slide?.shapes.find((sh) => sh.role === 'title')?.text ?? `Slide ${slideIndex + 1}`,
    sequence,
  };
}

/** Captions bar text: first notes line (live speech stays open). */
export function captionText(deck: SlideDeck, slideIndex: number): string {
  if (!normalizeShowSettings(deck.showSettings).captions) return '';
  return (deck.slides[slideIndex]?.notes ?? '').split('\n')[0]?.trim() ?? '';
}

export interface ShowInkStroke {
  slideIndex: number;
  tool: 'pen' | 'highlighter';
  color: string;
  points: { x: number; y: number }[];
}

/** Keep ink: strokes become freeform-ish line shapes recorded on the
 * slide as ink shapes via name marker; discard returns deck unchanged. */
export function keepShowInk(deck: SlideDeck, strokes: ShowInkStroke[]): SlideDeck {
  if (!strokes.length) return deck;
  return {
    ...deck,
    slides: deck.slides.map((slide, i) => {
      const mine = strokes.filter((s) => s.slideIndex === i && s.points.length > 1);
      if (!mine.length) return slide;
      const shapes = mine.map((stroke, k) => {
        const xs = stroke.points.map((p) => p.x);
        const ys = stroke.points.map((p) => p.y);
        const base = slide.shapes[0];
        return makeSlideShape({
          ...base,
          id: `show-ink-${i}-${k}-${stroke.points.length}`,
          kind: 'ink' as const,
          name: `Show ink (${stroke.tool})`,
          text: '',
          role: 'none' as const,
          x: Math.min(...xs) * deck.widthIn,
          y: Math.min(...ys) * deck.heightIn,
          w: Math.max(0.1, (Math.max(...xs) - Math.min(...xs)) * deck.widthIn),
          h: Math.max(0.1, (Math.max(...ys) - Math.min(...ys)) * deck.heightIn),
          fill: 'transparent',
          lineColor: stroke.color,
          inkTool: stroke.tool,
          inkPoints: stroke.points.map((p) => ({
            x: p.x * deck.widthIn,
            y: p.y * deck.heightIn,
            pressure: 0.5,
            tiltX: 0,
            tiltY: 0,
            t: 0,
          })),
        });
      });
      return { ...slide, shapes: [...slide.shapes, ...shapes].slice(0, 500) };
    }),
  };
}

export function showSummary(deck: SlideDeck): string {
  const s = normalizeShowSettings(deck.showSettings);
  const seq = showSequence(deck);
  return `${s.type} show, ${seq.length} slides, ${s.advanceMode} advance${s.loop ? ', loop' : ''}${s.presenterView ? ', presenter view' : ''}${s.captions ? ', captions' : ''}`;
}

export function formatShowClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

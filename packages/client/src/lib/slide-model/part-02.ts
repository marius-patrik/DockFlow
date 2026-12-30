/** Part 2 of 2 — split from ../slide-model.ts; entry re-exports all parts. */

import { z } from 'zod';
import { SLIDE_FONT_SIZE } from '../slide-font';
import type { SlideShape } from './part-01';
import {
  slideBackgroundFillSchema,
  slideCaptionCueSchema,
  slideCommentSchema,
  slideHeaderFooterSchema,
  slideLayoutSchema,
  slideRecordStrokeSchema,
  slideShapeSchema,
  slideThemeSchema,
  slideTransitionSchema,
} from './part-01';

export const slideRecordingSchema = z.object({
  narrationDataUrl: z.string().max(12_000_000).default(''),
  narrationMime: z.string().max(100).default(''),
  narrationDurationMs: z.number().min(0).max(3_600_000).default(0),
  recordedAt: z.string().max(40).default(''),
  strokes: z.array(slideRecordStrokeSchema).max(500).default([]),
  captions: z.array(slideCaptionCueSchema).max(1_000).default([]),
  cameo: z.boolean().default(false),
  cameoCorner: z.enum(['bottomRight', 'bottomLeft', 'topRight', 'topLeft']).default('bottomRight'),
});

/** Record/export settings (slice 19, §9). */
export const slideRecordSettingsSchema = z.object({
  quality: z.enum(['1080p', '720p', '480p']).default('1080p'),
  format: z.enum(['mp4', 'wmv', 'webm']).default('mp4'),
  useRecordedTimings: z.boolean().default(true),
  useRecordedNarrations: z.boolean().default(true),
  secondsPerSlide: z.number().min(1).max(600).default(5),
  camera: z.boolean().default(false),
  microphone: z.boolean().default(true),
  teleprompter: z.boolean().default(false),
  teleprompterSpeed: z.number().min(0.25).max(4).default(1),
  teleprompterFontSize: z.number().int().min(12).max(72).default(24),
  publishTarget: z.string().max(200).default(''),
});
export type SlideRecordSettings = z.infer<typeof slideRecordSettingsSchema>;

/** Review settings (slice 20, §10): proofing, accessibility, comments,
 * compare, ink, restrict editing, editor pane. */
export const slideReviewSettingsSchema = z.object({
  proofingLanguage: z.string().max(35).default('en'),
  detectLanguage: z.boolean().default(true),
  checkSpelling: z.boolean().default(true),
  checkGrammar: z.boolean().default(true),
  checkContextualSpelling: z.boolean().default(true),
  checkRepeatedWords: z.boolean().default(true),
  keepAccessibilityCheckerRunning: z.boolean().default(false),
  showComments: z.boolean().default(true),
  hideInk: z.boolean().default(false),
  restrictEditing: z.boolean().default(false),
  blockedAuthors: z.array(z.string().max(200)).max(100).default([]),
  customDictionary: z.array(z.string().max(100)).max(2_000).default([]),
  ignoreAllWords: z.array(z.string().max(100)).max(2_000).default([]),
  autoCorrect: z
    .array(z.object({ from: z.string().max(100), to: z.string().max(200) }))
    .max(500)
    .default([]),
  editorClarity: z.boolean().default(true),
  editorConciseness: z.boolean().default(true),
  editorFormality: z.boolean().default(true),
  compareTracking: z.boolean().default(false),
  translateFrom: z.string().max(35).default('en'),
  translateTo: z.string().max(35).default('cs'),
});
export type SlideReviewSettings = z.infer<typeof slideReviewSettingsSchema>;

/** One merged change from Compare (slice 20, §10). */
export const slideReviewRevisionSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['insertion', 'deletion', 'formatting', 'slide']).default('insertion'),
  slideId: z.string().max(64).default(''),
  slideIndex: z.number().int().min(0).max(500).default(0),
  shapeId: z.string().max(64).default(''),
  before: z.string().max(4_000).default(''),
  after: z.string().max(4_000).default(''),
  author: z.string().max(200).default(''),
  status: z.enum(['pending', 'accepted', 'rejected']).default('pending'),
});
export type SlideReviewRevision = z.infer<typeof slideReviewRevisionSchema>;

/** One drawing guide (slice 21, §11.3). */
export const slideGuideSchema = z.object({
  id: z.string().min(1).max(64),
  orientation: z.enum(['horizontal', 'vertical']).default('vertical'),
  positionIn: z.number().min(-20).max(40).default(0),
  color: z.string().max(32).default('#ff0000'),
});
export type SlideGuide = z.infer<typeof slideGuideSchema>;

/** View settings (slice 21, §11): presentation/master views, panes,
 * ruler/grid/guides, zoom, colour mode, sections, chrome. */
export const slideViewSettingsSchema = z.object({
  mode: z
    .enum([
      'normal',
      'outline',
      'sorter',
      'notesPage',
      'reading',
      'slideShow',
      'slideMaster',
      'handoutMaster',
      'notesMaster',
    ])
    .default('normal'),
  showNotesPane: z.boolean().default(true),
  notesPaneHeightPx: z.number().int().min(40).max(600).default(120),
  showCommentsPane: z.boolean().default(false),
  showRuler: z.boolean().default(false),
  showGridlines: z.boolean().default(false),
  showGuides: z.boolean().default(true),
  snapToGrid: z.boolean().default(true),
  snapToGuides: z.boolean().default(true),
  snapToShapes: z.boolean().default(true),
  gridSpacingIn: z.number().min(0.01).max(5).default(0.1),
  displayGridOnScreen: z.boolean().default(false),
  gridDefaultForNew: z.boolean().default(false),
  guides: z.array(slideGuideSchema).max(200).default([]),
  zoomPercent: z.number().int().min(10).max(400).default(100),
  fitToWindow: z.boolean().default(true),
  sorterZoomPercent: z.number().int().min(10).max(400).default(100),
  colorMode: z.enum(['color', 'grayscale', 'blackAndWhite']).default('color'),
  outlineShowFormatting: z.boolean().default(true),
  outlineCollapsedLevels: z.array(z.number().int().min(0).max(8)).max(9).default([]),
  collapsedSections: z.array(z.string().max(100)).max(100).default([]),
  statusBarNotes: z.boolean().default(true),
  statusBarComments: z.boolean().default(true),
  ribbonDisplay: z
    .enum(['autoHide', 'showTabs', 'showTabsAndCommands'])
    .default('showTabsAndCommands'),
  quickAccessPosition: z.enum(['above', 'below', 'hidden']).default('above'),
  taskPaneDock: z.enum(['right', 'left', 'floating', 'hidden']).default('right'),
  officeTheme: z.enum(['colorful', 'darkGray', 'black', 'white', 'system']).default('system'),
  windowArrangement: z.enum(['cascade', 'tile', 'split']).default('tile'),
});
export type SlideViewSettings = z.infer<typeof slideViewSettingsSchema>;

/** Layouts/Masters/Themes (slice 22, §12). Geometry authored 13.333x7.5in. */
export const slidePlaceholderTypeSchema = z.enum([
  'title',
  'body',
  'content',
  'text',
  'picture',
  'chart',
  'table',
  'smartart',
  'media',
  'onlineImage',
  'date',
  'footer',
  'slideNumber',
]);
export type SlidePlaceholderType = z.infer<typeof slidePlaceholderTypeSchema>;

export const slidePlaceholderSchema = z.object({
  id: z.string().min(1).max(64),
  type: slidePlaceholderTypeSchema.default('content'),
  prompt: z.string().max(300).default('Click to add text'),
  x: z.number().min(-20).max(40).default(0.7),
  y: z.number().min(-20).max(40).default(1.9),
  w: z.number().min(0.05).max(40).default(11.9),
  h: z.number().min(0.02).max(40).default(4.5),
  fontSize: z.number().min(6).max(200).default(24),
  align: z.enum(['left', 'center', 'right', 'justify', 'distributed']).default('left'),
});
export type SlidePlaceholder = z.infer<typeof slidePlaceholderSchema>;

export const slideLayoutDefSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(100).default('Custom layout'),
  /** Built-in layout this def mirrors; null = custom. */
  builtIn: slideLayoutSchema.nullable().default(null),
  placeholders: z.array(slidePlaceholderSchema).max(50).default([]),
  showInGallery: z.boolean().default(true),
  hideBackgroundGraphics: z.boolean().default(false),
});
export type SlideLayoutDef = z.infer<typeof slideLayoutDefSchema>;

/** Master text style for title or one body level (1-9). */
export const slideMasterTextStyleSchema = z.object({
  fontFamily: z.string().max(100).default('Calibri'),
  fontSize: z.number().min(6).max(200).default(24),
  color: z.string().max(32).default('#111111'),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  listType: z.enum(['none', 'bullet', 'number']).default('bullet'),
  bulletChar: z.string().max(8).default('•'),
  /** Empty = follow text colour. Mirrors the shape list fields (§2.4). */
  bulletColor: z.string().max(32).default(''),
  bulletSizePct: z.number().min(25).max(400).default(100),
  bulletIndentIn: z.number().min(0).max(2).default(0.25),
  numberStyle: z
    .enum([
      'decimalPeriod',
      'decimalParen',
      'decimalParenBoth',
      'lowerAlphaPeriod',
      'upperAlphaPeriod',
      'lowerRomanPeriod',
      'upperRomanPeriod',
      'lowerAlphaParen',
      'upperAlphaParen',
      'lowerRomanParen',
      'upperRomanParen',
    ])
    .default('decimalPeriod'),
  numberStart: z.number().int().min(0).max(9999).default(1),
});
export type SlideMasterTextStyle = z.infer<typeof slideMasterTextStyleSchema>;

/** Set-as-default style captured from a shape (text box / shape / line). */
export const slideDefaultStyleSchema = z.object({
  fontFamily: z.string().max(100).default('Calibri'),
  fontSize: z.number().min(6).max(200).default(24),
  color: z.string().max(32).default('#111111'),
  bold: z.boolean().default(false),
  fill: z.string().max(32).default('transparent'),
  lineColor: z.string().max(32).default('transparent'),
  lineWidth: z.number().min(0).max(24).default(1.5),
});

export const slideMasterSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(100).default('Slide master'),
  /** Preserve master: never auto-deleted, delete refused. */
  preserve: z.boolean().default(false),
  theme: slideThemeSchema.prefault({}),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  /** Master graphics shown on slides using this master. */
  shapes: z.array(slideShapeSchema).max(200).default([]),
  titleStyle: slideMasterTextStyleSchema.prefault({ fontSize: SLIDE_FONT_SIZE.title, bold: true }),
  /** Body levels 1-9. */
  bodyStyles: z.array(slideMasterTextStyleSchema).max(9).default([]),
  defaultTextStyle: slideDefaultStyleSchema.prefault({}),
  defaultShapeStyle: slideDefaultStyleSchema.prefault({ fill: '#2563eb' }),
  defaultLineStyle: slideDefaultStyleSchema.prefault({ lineColor: '#111111' }),
  layouts: z.array(slideLayoutDefSchema).max(100).default([]),
});
export type SlideMaster = z.infer<typeof slideMasterSchema>;

export const slideHandoutMasterSchema = z.object({
  slidesPerPage: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(6), z.literal(9)])
    .default(6),
  theme: slideThemeSchema.prefault({}),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  placeholders: z.array(slidePlaceholderSchema).max(20).default([]),
});

export const slideNotesMasterSchema = z.object({
  theme: slideThemeSchema.prefault({}),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  placeholders: z.array(slidePlaceholderSchema).max(20).default([]),
});

export const slideSchema = z.object({
  id: z.string().min(1).max(64),
  background: z.string().max(32).default('#ffffff'),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  hideBackgroundGraphics: z.boolean().default(false),
  /** Per-slide theme (apply-to-selected); null = deck theme. */
  themeOverride: slideThemeSchema.nullable().default(null),
  notes: z.string().max(20_000).default(''),
  layout: slideLayoutSchema.default('title-content'),
  /** Master/layout assignment (slice 22, §12); empty = deck default. */
  masterId: z.string().max(64).default(''),
  layoutId: z.string().max(64).default(''),
  hidden: z.boolean().default(false),
  /** Named bookmark for hyperlink / zoom targeting (slice 12). */
  bookmark: z.string().max(100).default(''),
  /** Section name for Section Zoom (slice 12). */
  section: z.string().max(100).default(''),
  transition: slideTransitionSchema.prefault({}),
  /** Recorded narration/ink/captions (slice 19, §9). */
  recording: slideRecordingSchema.prefault({}),
  comments: z.array(slideCommentSchema).max(500).default([]),
  shapes: z.array(slideShapeSchema).max(500),
});
export type Slide = z.infer<typeof slideSchema>;

export const slidePropertiesSchema = z.object({
  author: z.string().max(300).default(''),
  subject: z.string().max(300).default(''),
  keywords: z.string().max(500).default(''),
  comments: z.string().max(2_000).default(''),
  category: z.string().max(200).default(''),
  status: z.string().max(100).default(''),
  company: z.string().max(300).default(''),
});

/** Set Up Slide Show (slice 18, §8). */
export const slideShowSettingsSchema = z.object({
  type: z.enum(['speaker', 'individual', 'kiosk']).default('speaker'),
  loop: z.boolean().default(false),
  withoutNarration: z.boolean().default(false),
  withoutAnimation: z.boolean().default(false),
  disableHardwareAcceleration: z.boolean().default(false),
  slidesMode: z.enum(['all', 'range', 'custom']).default('all'),
  rangeFrom: z.number().int().min(1).max(500).default(1),
  rangeTo: z.number().int().min(1).max(500).default(500),
  customShowName: z.string().max(100).default(''),
  advanceMode: z.enum(['manual', 'timings']).default('timings'),
  presenterView: z.boolean().default(false),
  showOnDisplay: z.string().max(100).default('primary'),
  resolution: z.string().max(32).default('auto'),
  playNarrations: z.boolean().default(true),
  useTimings: z.boolean().default(true),
  showMediaControls: z.boolean().default(true),
  captions: z.boolean().default(false),
  captionLanguage: z.string().max(35).default('en'),
  spokenLanguage: z.string().max(35).default('en'),
  captionPosition: z.enum(['bottom', 'top', 'below']).default('bottom'),
  captionFontSize: z.enum(['small', 'medium', 'large']).default('medium'),
});
export type SlideShowSettings = z.infer<typeof slideShowSettingsSchema>;

export const slideDeckSchema = z.object({
  title: z.string().max(300).default('Untitled presentation'),
  properties: slidePropertiesSchema.prefault({}),
  /** Mark as final: read-only until unmarked (server-enforced). */
  final: z.boolean().default(false),
  /** Pinned in the Recent presentations list. */
  pinned: z.boolean().default(false),
  widthIn: z.number().min(4).max(30).default(13.333),
  heightIn: z.number().min(3).max(30).default(7.5),
  theme: slideThemeSchema.prefault({}),
  footerText: z.string().max(300).default(''),
  showSlideNumber: z.boolean().default(false),
  showFooter: z.boolean().default(false),
  showDate: z.boolean().default(false),
  headerFooter: slideHeaderFooterSchema.prefault({}),
  /** Custom shows (slice 12): named slide subsets for links. */
  customShows: z
    .array(
      z.object({
        name: z.string().max(100).default('Custom show'),
        slideIds: z.array(z.string().max(64)).max(500).default([]),
      }),
    )
    .max(50)
    .default([]),
  /** Saved custom themes (slice 15, §5). */
  customThemes: z.array(slideThemeSchema).max(50).default([]),
  designIdeasDismissed: z.array(z.string().max(100)).max(100).default([]),
  /** Transitions (slice 16, §6): replay on apply; heavy kinds → fade. */
  transitionAutoPreview: z.boolean().default(true),
  transitionReducedMotion: z.boolean().default(false),
  /** Slide Show setup (slice 18, §8). */
  showSettings: slideShowSettingsSchema.prefault({}),
  /** Record/export settings (slice 19, §9). */
  recordSettings: slideRecordSettingsSchema.prefault({}),
  /** Review settings + compare revisions (slice 20, §10). */
  reviewSettings: slideReviewSettingsSchema.prefault({}),
  reviewRevisions: z.array(slideReviewRevisionSchema).max(2_000).default([]),
  /** View settings (slice 21, §11). */
  viewSettings: slideViewSettingsSchema.prefault({}),
  /** Masters/layouts (slice 22, §12); empty = synthesised default master. */
  masters: z.array(slideMasterSchema).max(20).default([]),
  activeMasterId: z.string().max(64).default(''),
  handoutMaster: slideHandoutMasterSchema.prefault({}),
  notesMaster: slideNotesMasterSchema.prefault({}),
  slides: z.array(slideSchema).min(1).max(500),
});
export type SlideDeck = z.infer<typeof slideDeckSchema>;

export function newSlideId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** A shape with every model default filled in; callers override what differs. */
export function makeSlideShape(partial: Partial<z.input<typeof slideShapeSchema>>): SlideShape {
  return slideShapeSchema.parse({
    id: newSlideId(),
    kind: 'text',
    x: 1,
    y: 1,
    w: 4,
    h: 1,
    ...partial,
  });
}

/** A transition with every model default filled in; callers override what differs. */
export function makeSlideTransition(
  partial: Partial<z.input<typeof slideTransitionSchema>> = {},
): z.infer<typeof slideTransitionSchema> {
  return slideTransitionSchema.parse(partial);
}

/** A slide with every model default filled in; callers override what differs. */
export function makeSlide(partial: Partial<z.input<typeof slideSchema>> = {}): Slide {
  return slideSchema.parse({ id: newSlideId(), ...partial });
}

export function blankSlide(title = 'Click to add title'): Slide {
  return slideSchema.parse({
    id: newSlideId(),
    shapes: [
      makeSlideShape({
        kind: 'text',
        role: 'title',
        name: 'Title',
        x: 0.7,
        y: 0.5,
        w: 11.9,
        h: 1.1,
        text: title,
        fontSize: SLIDE_FONT_SIZE.title,
        bold: true,
      }),
      makeSlideShape({
        kind: 'text',
        role: 'body',
        name: 'Body',
        x: 0.7,
        y: 1.9,
        w: 11.9,
        h: 4.5,
        text: 'Click to add text',
        fontSize: SLIDE_FONT_SIZE.heading,
        color: '#333333',
      }),
    ],
  });
}

export function blankDeck(): SlideDeck {
  return slideDeckSchema.parse({
    title: 'Untitled presentation',
    slides: [blankSlide('Untitled presentation')],
  });
}

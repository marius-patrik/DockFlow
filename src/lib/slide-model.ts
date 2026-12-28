import { z } from 'zod';

/** Slide deck model shared by client editor and server PPTX conversion.
 * Coordinates are inches, origin top-left (the PPTX unit).
 * Every field added after slice 1 carries a zod default, so decks saved
 * by older builds (Postgres JSON / localStorage) parse unchanged. */

export const slideAnimationSchema = z.object({
  effect: z.enum(['none', 'appear', 'fade', 'fly-in', 'zoom', 'wipe']).default('none'),
  start: z.enum(['on-click', 'with-previous', 'after-previous']).default('on-click'),
  durationMs: z.number().min(0).max(60_000).default(500),
  delayMs: z.number().min(0).max(60_000).default(0),
});

/** Animations (slice 17, §7): one entry per effect on an object.
 * `repeatCount`: 0 = play once, -1 = until next click,
 * -2 = until end of slide, n>0 = repeat n extra times. */
export const slideAnimationEntrySchema = z.object({
  id: z.string().min(1).max(64).default('anim'),
  category: z.enum(['entrance', 'emphasis', 'exit', 'path']).default('entrance'),
  effect: z.string().min(1).max(64).default('fade'),
  start: z.enum(['on-click', 'with-previous', 'after-previous']).default('on-click'),
  durationMs: z.number().min(0).max(60_000).default(500),
  delayMs: z.number().min(0).max(60_000).default(0),
  direction: z
    .enum([
      'none',
      'left',
      'right',
      'top',
      'bottom',
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'horizontal',
      'vertical',
      'in',
      'out',
      'clockwise',
      'counterclockwise',
    ])
    .default('none'),
  sequence: z
    .enum([
      'as-one',
      'all-at-once',
      'by-word',
      'by-letter',
      'by-paragraph',
      'by-level',
      'by-series',
      'by-category',
      'by-element',
      'one-by-one',
    ])
    .default('as-one'),
  repeatCount: z.number().int().min(-2).max(999).default(0),
  rewind: z.boolean().default(false),
  autoReverse: z.boolean().default(false),
  smoothStartPct: z.number().min(0).max(100).default(0),
  smoothEndPct: z.number().min(0).max(100).default(0),
  bounceEnd: z.boolean().default(false),
  afterEffect: z.enum(['none', 'dim', 'hide-after', 'hide-next-click']).default('none'),
  dimColor: z.string().max(32).default('#808080'),
  sound: z.string().max(64).default('none'),
  triggerKind: z.enum(['none', 'click-shape', 'bookmark']).default('none'),
  triggerShapeId: z.string().max(64).default(''),
  triggerBookmark: z.string().max(100).default(''),
  pathKind: z.string().max(64).default(''),
  pathPoints: z
    .array(z.object({ x: z.number().min(-30).max(30), y: z.number().min(-30).max(30) }))
    .max(200)
    .default([]),
  pathClosed: z.boolean().default(false),
  pathReversed: z.boolean().default(false),
  pathOriginLocked: z.boolean().default(false),
});

export const slideTableSchema = z.object({
  rows: z
    .array(z.array(z.string().max(2_000)).max(20))
    .max(50)
    .default([]),
  headerRow: z.boolean().default(true),
  bandedRows: z.boolean().default(true),
  /** Draw Table geometry (slice 10): unequal columns/rows, inches.
   * Empty = equal split of the shape box. */
  colWidthsIn: z.array(z.number().min(0.05).max(30)).max(20).default([]),
  rowHeightsIn: z.array(z.number().min(0.05).max(30)).max(50).default([]),
  /** Embedded spreadsheet (slice 10): cells may hold formulas. */
  embeddedSheet: z.boolean().default(false),
  sheetName: z.string().max(100).default('Sheet1'),
});

export const slideChartSchema = z.object({
  chartType: z
    .enum([
      'column',
      'bar',
      'line',
      'area',
      'pie',
      'doughnut',
      'scatter',
      'radar',
      'waterfall',
      'funnel',
      'histogram',
      'treemap',
      'sunburst',
      'stock',
      'surface',
      'map',
      'boxWhisker',
      'combo',
    ])
    .default('column'),
  categories: z.array(z.string().max(200)).max(50).default([]),
  series: z
    .array(
      z.object({
        name: z.string().max(200).default('Series'),
        values: z.array(z.number()).max(50).default([]),
        color: z.string().max(32).default('#2563eb'),
      }),
    )
    .max(10)
    .default([]),
});

export const slideShapeSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum([
    'text',
    'rect',
    'ellipse',
    'line',
    'image',
    'triangle',
    'diamond',
    'arrow',
    'star',
    'table',
    'chart',
    'ink',
    'icon',
    'smartart',
    'video',
    'audio',
    'cameo',
  ]),
  x: z.number().min(-20).max(40),
  y: z.number().min(-20).max(40),
  w: z.number().min(0.05).max(40),
  h: z.number().min(0.02).max(40),
  rotation: z.number().min(-360).max(360).default(0),
  flipH: z.boolean().default(false),
  flipV: z.boolean().default(false),
  name: z.string().max(200).default(''),
  role: z.enum(['none', 'title', 'body', 'content']).default('none'),
  text: z.string().max(20_000).default(''),
  fontFamily: z.string().max(100).default('Calibri'),
  fontSize: z.number().min(6).max(200).default(24),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  strike: z.boolean().default(false),
  /** Character formatting (slice 6, §2.3 Font). */
  baseline: z.enum(['none', 'super', 'sub']).default('none'),
  baselineOffsetPct: z.number().min(-100).max(100).default(0),
  highlight: z.string().max(32).default('transparent'),
  charSpacingPt: z.number().min(-10).max(50).default(0),
  caps: z.enum(['none', 'small', 'all']).default('none'),
  equalizeHeight: z.boolean().default(false),
  textShadow: z.boolean().default(false),
  textOutline: z.boolean().default(false),
  textGlow: z.boolean().default(false),
  textReflection: z.boolean().default(false),
  textRotation3d: z.number().min(-180).max(180).default(0),
  kerning: z.boolean().default(true),
  ligatures: z.enum(['none', 'standard', 'discretionary', 'historical']).default('standard'),
  numberForm: z.enum(['default', 'lining', 'oldstyle']).default('default'),
  numberSpacing: z.enum(['default', 'proportional', 'tabular']).default('default'),
  stylisticSet: z.number().int().min(0).max(20).default(0),
  lineHeight: z.number().min(0.5).max(4).default(1.2),
  color: z.string().max(32).default('#111111'),
  fill: z.string().max(32).default('transparent'),
  lineColor: z.string().max(32).default('transparent'),
  lineWidth: z.number().min(0).max(24).default(1.5),
  dash: z.enum(['solid', 'dash', 'dot', 'dashDot', 'longDash', 'roundDot']).default('solid'),
  /** Drawing (slice 8, §2.5): preset geometry, group, fill, outline, effects. */
  geometry: z.string().max(40).default(''),
  groupId: z.string().max(64).default(''),
  fillType: z.enum(['solid', 'none', 'gradient', 'picture', 'texture']).default('solid'),
  gradientFrom: z.string().max(32).default('#2563eb'),
  gradientTo: z.string().max(32).default('#93c5fd'),
  gradientAngle: z.number().min(0).max(360).default(90),
  fillImageDataUrl: z.string().max(8_000_000).optional(),
  texture: z.enum(['none', 'dots', 'diagonal', 'grid', 'cross', 'waves']).default('none'),
  lineCap: z.enum(['flat', 'round', 'square']).default('flat'),
  lineJoin: z.enum(['miter', 'round', 'bevel']).default('miter'),
  arrowStart: z.enum(['none', 'arrow', 'stealth', 'diamond', 'oval', 'triangle']).default('none'),
  arrowEnd: z.enum(['none', 'arrow', 'stealth', 'diamond', 'oval', 'triangle']).default('none'),
  effectPreset: z.string().max(40).default(''),
  shapeShadow: z.boolean().default(false),
  shapeReflection: z.boolean().default(false),
  shapeGlow: z.boolean().default(false),
  shapeSoftEdges: z.boolean().default(false),
  shapeBevel: z.boolean().default(false),
  shapeRotation3d: z.number().min(-180).max(180).default(0),
  shapeRotation3dY: z.number().min(-180).max(180).default(0),
  quickStyle: z.string().max(40).default(''),
  opacity: z.number().min(0).max(1).default(1),
  align: z.enum(['left', 'center', 'right', 'justify', 'distributed']).default('left'),
  valign: z.enum(['top', 'middle', 'bottom']).default('top'),
  /** Paragraph formatting (slice 7, §2.4 Paragraph). */
  listType: z.enum(['none', 'bullet', 'number']).default('none'),
  bulletChar: z.string().max(8).default('•'),
  /** Empty = follow text colour. */
  bulletColor: z.string().max(32).default(''),
  bulletSizePct: z.number().min(25).max(400).default(100),
  bulletIndentIn: z.number().min(0).max(2).default(0.25),
  bulletImageDataUrl: z.string().max(2_000_000).optional(),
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
  /** Custom numbering format; %1 is the number. Empty = style default. */
  numberFormat: z.string().max(40).default(''),
  /** Per-line list level 0-8, parallel to text lines. */
  listLevels: z.array(z.number().int().min(0).max(8)).max(500).default([]),
  spaceBeforePt: z.number().min(0).max(200).default(0),
  spaceAfterPt: z.number().min(0).max(200).default(0),
  lineSpacingMode: z.enum(['multiple', 'exact', 'atLeast']).default('multiple'),
  lineSpacingPt: z.number().min(1).max(500).default(24),
  textDirection: z.enum(['horizontal', 'rotate90', 'rotate270', 'stacked']).default('horizontal'),
  columns: z.number().int().min(1).max(8).default(1),
  columnSpacingIn: z.number().min(0).max(2).default(0.5),
  indentLeftIn: z.number().min(-2).max(10).default(0),
  indentRightIn: z.number().min(-2).max(10).default(0),
  indentFirstLineIn: z.number().min(-2).max(10).default(0),
  tabStops: z
    .array(
      z.object({
        posIn: z.number().min(0).max(30),
        align: z.enum(['left', 'center', 'right', 'decimal']).default('left'),
        leader: z.enum(['none', 'dot', 'dash', 'underscore']).default('none'),
      }),
    )
    .max(32)
    .default([]),
  autoFit: z.enum(['none', 'shrink', 'resize']).default('none'),
  wordWrap: z.boolean().default(true),
  marginLeftIn: z.number().min(0).max(5).default(0.1),
  marginRightIn: z.number().min(0).max(5).default(0.1),
  marginTopIn: z.number().min(0).max(5).default(0.05),
  marginBottomIn: z.number().min(0).max(5).default(0.05),
  rtl: z.boolean().default(false),
  keepLinesTogether: z.boolean().default(false),
  keepWithNext: z.boolean().default(false),
  widowControl: z.boolean().default(true),
  hyperlink: z.string().max(2_000).default(''),
  altText: z.string().max(1_000).default(''),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
  animation: slideAnimationSchema.prefault({}),
  /** Animations list (slice 17); empty = fall back to legacy single. */
  animations: z.array(slideAnimationEntrySchema).max(50).default([]),
  table: slideTableSchema.optional(),
  chart: slideChartSchema.optional(),
  imageDataUrl: z.string().max(8_000_000).optional(),
  /** Picture insert (slice 10, §3.1): crop, corrections, frame, placeholder. */
  cropLeftPct: z.number().min(0).max(90).default(0),
  cropRightPct: z.number().min(0).max(90).default(0),
  cropTopPct: z.number().min(0).max(90).default(0),
  cropBottomPct: z.number().min(0).max(90).default(0),
  /** -100..100, 0 = unchanged. */
  imageBrightness: z.number().min(-100).max(100).default(0),
  imageContrast: z.number().min(-100).max(100).default(0),
  imageGrayscale: z.boolean().default(false),
  frameShape: z.enum(['rect', 'rounded', 'oval']).default('rect'),
  /** Empty picture placeholder awaiting Replace Picture. */
  picturePlaceholder: z.boolean().default(false),
  /** Draw ink (slice 11, §4): stroke points in slide inches. */
  inkTool: z.enum(['pen', 'highlighter', 'pencil']).default('pen'),
  inkWidthPt: z.number().min(0.25).max(72).default(2.25),
  inkPoints: z
    .array(
      z.object({
        x: z.number().min(-20).max(40),
        y: z.number().min(-20).max(40),
        pressure: z.number().min(0).max(1).default(0.5),
        tiltX: z.number().min(-90).max(90).default(0),
        tiltY: z.number().min(-90).max(90).default(0),
        /** Milliseconds from stroke start, for Ink Replay. */
        t: z.number().min(0).max(3_600_000).default(0),
      }),
    )
    .max(10_000)
    .default([]),
  /** Closed freeform (converted ink / polygon scribble). */
  inkClosed: z.boolean().default(false),
  /** Illustrations (slice 12, §3.2): icon + SmartArt shapes. */
  iconId: z.string().max(64).default(''),
  iconColor: z.string().max(32).default('#2563eb'),
  smartArtLayout: z.string().max(64).default(''),
  /** Node text; a node may carry grouped sub-level paragraphs as
   * indented lines (Convert to SmartArt, §2.4). */
  smartArtItems: z.array(z.string().max(2_000)).max(50).default([]),
  /** Per-item paragraph level 0-8, parallel to smartArtItems
   * (empty on graphics inserted before Convert to SmartArt). */
  smartArtItemLevels: z.array(z.number().int().min(0).max(8)).max(50).default([]),
  /** Links (slice 12, §3.3): hyperlink + action settings + zoom. */
  linkKind: z
    .enum([
      'none',
      'web',
      'email',
      'slide',
      'file',
      'newDocument',
      'bookmark',
      'customShow',
      'zoomSlide',
      'zoomSection',
      'zoomSummary',
    ])
    .default('none'),
  /** URL / email / slide id / file path / bookmark / section name. */
  linkTarget: z.string().max(2_000).default(''),
  screenTip: z.string().max(500).default(''),
  actionOn: z.enum(['none', 'click', 'hover']).default('none'),
  actionKind: z
    .enum(['none', 'hyperlink', 'runProgram', 'runMacro', 'playSound', 'oleAction'])
    .default('none'),
  actionTarget: z.string().max(2_000).default(''),
  /** Comments + Text (slice 13, §3.4/§3.5). */
  wordArtStyle: z.string().max(64).default(''),
  fieldKind: z.enum(['none', 'dateTime', 'slideNumber', 'slideTotal']).default('none'),
  fieldFormat: z.string().max(64).default(''),
  fieldCalendar: z.enum(['gregory', 'buddhist', 'islamic']).default('gregory'),
  fieldLanguage: z.string().max(35).default('en'),
  fieldAutoUpdate: z.boolean().default(true),
  /** Linear-format equation source; text holds the professional form. */
  equationLinear: z.string().max(2_000).default(''),
  oleProgram: z.string().max(200).default(''),
  oleSource: z.string().max(2_000).default(''),
  oleDisplayAsIcon: z.boolean().default(false),
  /** Media (slice 14, §3.6): video/audio/cameo shapes. */
  mediaSource: z.string().max(16_000_000).default(''),
  mediaKind: z
    .enum(['embedded', 'linked', 'online', 'recorded', 'screen', 'cameo', 'stock'])
    .default('embedded'),
  mediaMime: z.string().max(100).default(''),
  mediaDurationSec: z.number().min(0).max(86_400).default(0),
  mediaTrimStartSec: z.number().min(0).max(86_400).default(0),
  /** 0 = play to the end. */
  mediaTrimEndSec: z.number().min(0).max(86_400).default(0),
  mediaFadeInSec: z.number().min(0).max(60).default(0),
  mediaFadeOutSec: z.number().min(0).max(60).default(0),
  mediaPosterDataUrl: z.string().max(8_000_000).optional(),
  mediaStart: z.enum(['onClick', 'automatically', 'inClickSequence']).default('onClick'),
  mediaLoop: z.boolean().default(false),
  mediaRewind: z.boolean().default(false),
  mediaHideWhenNotPlaying: z.boolean().default(false),
  mediaPlayAcrossSlides: z.boolean().default(false),
  mediaVolume: z.number().min(0).max(1).default(1),
  mediaMuted: z.boolean().default(false),
  mediaCaptionsVtt: z.string().max(500_000).default(''),
  mediaCaptionsShown: z.boolean().default(true),
  mediaCaptionLabel: z.string().max(100).default('Captions'),
  cameoShape: z.enum(['rect', 'rounded', 'oval', 'circle']).default('rounded'),
  cameoEffect: z.enum(['none', 'blurBackground', 'softEdges', 'grayscale']).default('none'),
  /** Design (slice 15, §5): master/background graphic, hideable per slide. */
  backgroundGraphic: z.boolean().default(false),
  /** View (slice 21, §11.3): per-object grayscale/B&W print setting. */
  grayscaleSetting: z
    .enum([
      'automatic',
      'grayscale',
      'lightGrayscale',
      'inverseGrayscale',
      'black',
      'white',
      'blackWithGrayscaleFill',
      'whiteWithBlackFill',
      'dontShow',
    ])
    .default('automatic'),
});
export type SlideShape = z.infer<typeof slideShapeSchema>;
export type SlideAnimationEntry = z.infer<typeof slideAnimationEntrySchema>;

export const TRANSITION_KINDS = [
  'none',
  // Subtle
  'fade',
  'push',
  'wipe',
  'split',
  'reveal',
  'randomBars',
  'shape',
  'uncover',
  'cover',
  'flashOnce',
  'appear',
  'cut',
  // Exciting
  'morph',
  'dissolve',
  'checkerboard',
  'blinds',
  'clock',
  'ripple',
  'honeycomb',
  'glitter',
  'vortex',
  'shred',
  'switch',
  'flip',
  'gallery',
  'cube',
  'doors',
  'box',
  'zoom',
  'ferrisWheel',
  'conveyor',
  'rotate',
  'window',
  'orbit',
  'pan',
  'dynamicContent',
] as const;
export type TransitionKind = (typeof TRANSITION_KINDS)[number];

export const slideTransitionSchema = z.object({
  kind: z.enum(TRANSITION_KINDS).default('none'),
  durationMs: z.number().min(0).max(60_000).default(700),
  advanceOnClick: z.boolean().default(true),
  advanceAfterMs: z.number().min(0).max(3_600_000).default(0),
  /** Effect Options (slice 16, §6); pruned per kind by the engine. */
  direction: z
    .enum(['left', 'right', 'top', 'bottom', 'topLeft', 'topRight', 'bottomLeft', 'bottomRight'])
    .default('left'),
  orientation: z.enum(['horizontal', 'vertical']).default('horizontal'),
  inOut: z.enum(['in', 'out']).default('out'),
  shape: z.enum(['circle', 'diamond', 'plus', 'box']).default('circle'),
  throughBlack: z.boolean().default(false),
  pattern: z.enum(['horizontal', 'vertical']).default('horizontal'),
  spokes: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]).default(1),
  /** Dynamic Content scope; whole-slide renders until §17. */
  contentScope: z.enum(['slide', 'placeholders']).default('slide'),
  /** Built-in sound id, 'none', or 'custom' (soundDataUrl). */
  sound: z.string().max(64).default('none'),
  soundDataUrl: z.string().max(8_000_000).default(''),
  soundLoop: z.boolean().default(false),
});
export type SlideTransition = z.infer<typeof slideTransitionSchema>;

export const slideLayoutSchema = z.enum([
  'title',
  'title-content',
  'two-content',
  'section',
  'title-only',
  'blank',
  'comparison',
  'picture-caption',
  /** Layouts/Masters (slice 22, §12): full PowerPoint built-in set. */
  'content-caption',
  'title-vertical-text',
  'vertical-title-text',
]);
export type SlideLayout = z.infer<typeof slideLayoutSchema>;

export const slideCommentSchema = z.object({
  id: z.string().min(1).max(64),
  anchor: z.enum(['slide', 'shape', 'textRange']).default('slide'),
  shapeId: z.string().max(64).default(''),
  /** Character range within the anchored shape's text. */
  rangeStart: z.number().int().min(0).max(20_000).default(0),
  rangeEnd: z.number().int().min(0).max(20_000).default(0),
  author: z.string().max(200).default(''),
  body: z.string().max(4_000).default(''),
  createdAt: z.string().max(40).default(''),
  resolved: z.boolean().default(false),
  replies: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        author: z.string().max(200).default(''),
        body: z.string().max(4_000).default(''),
        createdAt: z.string().max(40).default(''),
      }),
    )
    .max(200)
    .default([]),
});
export type SlideComment = z.infer<typeof slideCommentSchema>;

export const slideHeaderFooterSchema = z.object({
  slideDateTime: z.boolean().default(false),
  slideDateAutoUpdate: z.boolean().default(true),
  slideDateFixedText: z.string().max(200).default(''),
  slideDateFormat: z.string().max(64).default('dmy'),
  slideDateLanguage: z.string().max(35).default('en'),
  slideFooter: z.boolean().default(false),
  slideFooterText: z.string().max(300).default(''),
  slideNumber: z.boolean().default(false),
  dontShowOnTitle: z.boolean().default(true),
  notesHeader: z.boolean().default(false),
  notesHeaderText: z.string().max(300).default(''),
  notesDateTime: z.boolean().default(false),
  notesFooter: z.boolean().default(false),
  notesFooterText: z.string().max(300).default(''),
  notesPageNumber: z.boolean().default(false),
});

/** Format Background fill (slice 15, §5). `slide.background` mirrors colour. */
export const slideBackgroundFillSchema = z.object({
  kind: z.enum(['solid', 'gradient', 'picture', 'texture', 'pattern']).default('solid'),
  color: z.string().max(32).default('#ffffff'),
  /** 0 = opaque, 1 = fully transparent. */
  transparency: z.number().min(0).max(1).default(0),
  gradientStops: z
    .array(
      z.object({
        color: z.string().max(32).default('#ffffff'),
        position: z.number().min(0).max(1).default(0),
      }),
    )
    .max(10)
    .default([]),
  gradientType: z.enum(['linear', 'radial']).default('linear'),
  gradientAngle: z.number().min(0).max(360).default(90),
  pictureDataUrl: z.string().max(8_000_000).default(''),
  texture: z.string().max(64).default('paper'),
  pattern: z.string().max(64).default('diagonal'),
  patternForeground: z.string().max(32).default('#2563eb'),
  patternBackground: z.string().max(32).default('#ffffff'),
  tile: z.boolean().default(true),
  tileScalePct: z.number().min(10).max(400).default(100),
  offsetXPct: z.number().min(-100).max(100).default(0),
  offsetYPct: z.number().min(-100).max(100).default(0),
  alignment: z
    .enum([
      'top-left',
      'top',
      'top-right',
      'left',
      'center',
      'right',
      'bottom-left',
      'bottom',
      'bottom-right',
    ])
    .default('center'),
});
export type SlideBackgroundFill = z.infer<typeof slideBackgroundFillSchema>;

export const slideThemeSchema = z.object({
  name: z.string().max(100).default('Dockflow'),
  background: z.string().max(32).default('#ffffff'),
  text: z.string().max(32).default('#111111'),
  accent: z.string().max(32).default('#2563eb'),
  headingFont: z.string().max(100).default('Calibri'),
  bodyFont: z.string().max(100).default('Calibri'),
  /** Theme fonts per script (slice 22, §12); empty = inherit Latin. */
  headingFontEa: z.string().max(100).default(''),
  bodyFontEa: z.string().max(100).default(''),
  headingFontCs: z.string().max(100).default(''),
  bodyFontCs: z.string().max(100).default(''),
  /** Design (slice 15): 12 theme colours dk1 lt1 dk2 lt2 accent1-6 hlink folHlink. */
  colors: z.array(z.string().max(32)).max(12).default([]),
  variant: z.string().max(100).default(''),
  effects: z.enum(['none', 'subtle', 'moderate', 'intense']).default('subtle'),
  backgroundStyle: z.string().max(64).default(''),
});
export type SlideTheme = z.infer<typeof slideThemeSchema>;

/** Record (slice 19, §9): per-slide narration, ink, captions, cameo. */
export const slideCaptionCueSchema = z.object({
  startMs: z.number().min(0).max(3_600_000).default(0),
  endMs: z.number().min(0).max(3_600_000).default(0),
  text: z.string().max(500).default(''),
});
export type SlideCaptionCue = z.infer<typeof slideCaptionCueSchema>;

export const slideRecordStrokeSchema = z.object({
  tool: z.enum(['pen', 'highlighter', 'laser']).default('pen'),
  color: z.string().max(32).default('#e81123'),
  points: z
    .array(
      z.object({
        x: z.number().min(0).max(1).default(0),
        y: z.number().min(0).max(1).default(0),
        tMs: z.number().min(0).max(3_600_000).default(0),
      }),
    )
    .max(2_000)
    .default([]),
});
export type SlideRecordStroke = z.infer<typeof slideRecordStrokeSchema>;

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
export type SlideDefaultStyle = z.infer<typeof slideDefaultStyleSchema>;

export const slideMasterSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().max(100).default('Slide master'),
  /** Preserve master: never auto-deleted, delete refused. */
  preserve: z.boolean().default(false),
  theme: slideThemeSchema.prefault({}),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  /** Master graphics shown on slides using this master. */
  shapes: z.array(slideShapeSchema).max(200).default([]),
  titleStyle: slideMasterTextStyleSchema.prefault({ fontSize: 40, bold: true }),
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
export type SlideHandoutMaster = z.infer<typeof slideHandoutMasterSchema>;

export const slideNotesMasterSchema = z.object({
  theme: slideThemeSchema.prefault({}),
  backgroundFill: slideBackgroundFillSchema.prefault({}),
  placeholders: z.array(slidePlaceholderSchema).max(20).default([]),
});
export type SlideNotesMaster = z.infer<typeof slideNotesMasterSchema>;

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
export function makeSlideShape(
  partial: Partial<SlideShape> & Pick<SlideShape, 'kind'>,
): SlideShape {
  return slideShapeSchema.parse({ id: newSlideId(), x: 1, y: 1, w: 4, h: 1, ...partial });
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
        fontSize: 40,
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
        fontSize: 24,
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

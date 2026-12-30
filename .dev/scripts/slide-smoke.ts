import JSZip from 'jszip';
import { addComment } from '../../packages/client/src/lib/add-comment';
import { alignShapeToSlide } from '../../packages/client/src/lib/align-shape-to-slide';
import { alignShapes } from '../../packages/client/src/lib/align-shapes';
import { applyDesignIdea } from '../../packages/client/src/lib/apply-design-idea';
import { applyFormat } from '../../packages/client/src/lib/apply-format';
import { applyLayoutToSlide } from '../../packages/client/src/lib/apply-layout-to-slide';
import { applyThemeToDeck } from '../../packages/client/src/lib/apply-theme-to-deck';
import { applyTransition } from '../../packages/client/src/lib/apply-transition';
import { arrangeShape } from '../../packages/client/src/lib/arrange-shape';
import { autoCorrectText } from '../../packages/client/src/lib/auto-correct-text';
import { autoFormatLine } from '../../packages/client/src/lib/auto-format-line';
import { backgroundCss } from '../../packages/client/src/lib/background-css';
import { backgroundStyleFill } from '../../packages/client/src/lib/background-style-fill';
import { blankTransition } from '../../packages/client/src/lib/blank-transition';
import { buildPhotoAlbumDeck } from '../../packages/client/src/lib/build-photo-album-deck';
import { captionsFromTranscript } from '../../packages/client/src/lib/captions-from-transcript';
import { captureFormat } from '../../packages/client/src/lib/capture-format';
import { changeCase } from '../../packages/client/src/lib/change-case';
import { classifyMediaSource } from '../../packages/client/src/lib/classify-media-source';
import { clearFormatting } from '../../packages/client/src/lib/clear-formatting';
import { clearNarration } from '../../packages/client/src/lib/clear-narration';
import { commentCounts } from '../../packages/client/src/lib/comment-counts';
import { countSlideTextMatches } from '../../packages/client/src/lib/count-slide-text-matches';
import { createCustomShow } from '../../packages/client/src/lib/create-custom-show';
import { createDeckFromTemplate } from '../../packages/client/src/lib/create-deck-from-template';
import { createSlideFromLayout } from '../../packages/client/src/lib/create-slide-from-layout';
import { deleteSlides } from '../../packages/client/src/lib/delete-slides';
import { designIdeas } from '../../packages/client/src/lib/design-ideas';
import { distributeShapes } from '../../packages/client/src/lib/distribute-shapes';
import { drawnTableShape } from '../../packages/client/src/lib/drawn-table-shape';
import { evaluateSheetCells } from '../../packages/client/src/lib/evaluate-sheet-cells';
import { exportVideoPlan } from '../../packages/client/src/lib/export-video-plan';
import { findSlideText } from '../../packages/client/src/lib/find-slide-text';
import { formatListNumber } from '../../packages/client/src/lib/format-list-number';
import { groupShapes } from '../../packages/client/src/lib/group-shapes';
import { inkToShape } from '../../packages/client/src/lib/ink-to-shape';
import { inspectSlideDeck } from '../../packages/client/src/lib/inspect-slide-deck';
import { jumpToSlideNumber } from '../../packages/client/src/lib/jump-to-slide-number';
import { lassoSelectIds } from '../../packages/client/src/lib/lasso-select-ids';
import { makeChartShape } from '../../packages/client/src/lib/make-chart-shape';
import { makeEmbeddedSheetShape } from '../../packages/client/src/lib/make-embedded-sheet-shape';
import { makeEquationShape } from '../../packages/client/src/lib/make-equation-shape';
import { makeFieldShape } from '../../packages/client/src/lib/make-field-shape';
import { makeGalleryShape } from '../../packages/client/src/lib/make-gallery-shape';
import { makeInkShape } from '../../packages/client/src/lib/make-ink-shape';
import { makeInsertTable } from '../../packages/client/src/lib/make-insert-table';
import { makeMediaShape } from '../../packages/client/src/lib/make-media-shape';
import { makePicturePlaceholder } from '../../packages/client/src/lib/make-picture-placeholder';
import { makeTableShape } from '../../packages/client/src/lib/make-table-shape';
import { makeWordArtShape } from '../../packages/client/src/lib/make-word-art-shape';
import { mediaInventory } from '../../packages/client/src/lib/media-inventory';
import { missingFonts } from '../../packages/client/src/lib/missing-fonts';
import { morphPairing } from '../../packages/client/src/lib/morph-pairing';
import { moveSlides } from '../../packages/client/src/lib/move-slides';
import { normalizeShowSettings } from '../../packages/client/src/lib/normalize-show-settings';
import { paintTransition } from '../../packages/client/src/lib/paint-transition';
import { paragraphLines } from '../../packages/client/src/lib/paragraph-lines';
import { parseClipboardPayload } from '../../packages/client/src/lib/parse-clipboard-payload';
import { parseThemeXml } from '../../packages/client/src/lib/parse-theme-xml';
import { parseWebVtt } from '../../packages/client/src/lib/parse-web-vtt';
import { pastePayload } from '../../packages/client/src/lib/paste-payload';
import { pointErase } from '../../packages/client/src/lib/point-erase';
import { presenterModel } from '../../packages/client/src/lib/presenter-model';
import { quickStylePatch } from '../../packages/client/src/lib/quick-style-patch';
import { recogniseInk } from '../../packages/client/src/lib/recognise-ink';
import { recordSummary } from '../../packages/client/src/lib/record-summary';
import { rehearseKeep } from '../../packages/client/src/lib/rehearse-keep';
import { replacePicture } from '../../packages/client/src/lib/replace-picture';
import { replaceSlideMatches } from '../../packages/client/src/lib/replace-slide-matches';
import { replaceSlideText } from '../../packages/client/src/lib/replace-slide-text';
import { replayDurationMs } from '../../packages/client/src/lib/replay-duration-ms';
import { replyToComment } from '../../packages/client/src/lib/reply-to-comment';
import { resetSlideToLayout } from '../../packages/client/src/lib/reset-slide-to-layout';
import { resizeDeck } from '../../packages/client/src/lib/resize-deck';
import { resolveHeaderFooter } from '../../packages/client/src/lib/resolve-header-footer';
import { rulerSnap } from '../../packages/client/src/lib/ruler-snap';
import { searchSlideTemplates } from '../../packages/client/src/lib/search-slide-templates';
import { searchStockImages } from '../../packages/client/src/lib/search-stock-images';
import { serializeClipboardPayload } from '../../packages/client/src/lib/serialize-clipboard-payload';
import { setCaptions } from '../../packages/client/src/lib/set-captions';
import { setCommentResolved } from '../../packages/client/src/lib/set-comment-resolved';
import { setNarration } from '../../packages/client/src/lib/set-narration';
import { shapesPayload } from '../../packages/client/src/lib/shapes-payload';
import { showKeyAction } from '../../packages/client/src/lib/show-key-action';
import { showSequence } from '../../packages/client/src/lib/show-sequence';
import { simplifyInk } from '../../packages/client/src/lib/simplify-ink';
import {
  addAnimation,
  animationPane,
  animationsCatalogue,
  clickStepCount,
  effectiveAnimations,
  paintAnimations,
  shapePlayback,
} from '../../packages/client/src/lib/slide-animations';
import { slideDeckInfo } from '../../packages/client/src/lib/slide-deck-info';
import { DESIGN_THEMES } from '../../packages/client/src/lib/slide-design';
import { themeToXml } from '../../packages/client/src/lib/slide-design-theme-to-xml';
import { SHAPE_GALLERY } from '../../packages/client/src/lib/slide-drawing';
import {
  chartToGrid,
  gridToChart,
  illustrationsCatalogue,
  makeGalleryChartShape,
  makeIconShape,
  makeSmartArtShape,
  makeZoomShape,
  resolveLink,
  searchIcons,
} from '../../packages/client/src/lib/slide-illustrations';
import { PEN_PRESETS } from '../../packages/client/src/lib/slide-ink';
import { SLIDE_THEMES } from '../../packages/client/src/lib/slide-layouts';
import {
  applyMaster,
  createSlideFromLayoutDef,
  ensureMasters,
  insertLayout,
  mastersSummary,
} from '../../packages/client/src/lib/slide-masters';
import {
  blankDeck,
  makeSlideShape,
  makeSlideTransition,
  slideDeckSchema,
} from '../../packages/client/src/lib/slide-model';
import { slideStatistics } from '../../packages/client/src/lib/slide-statistics';
import { slidesPayload } from '../../packages/client/src/lib/slides-payload';
import { stepFontSize } from '../../packages/client/src/lib/step-font-size';
import { strokeEraseIds } from '../../packages/client/src/lib/stroke-erase-ids';
import { themeColors } from '../../packages/client/src/lib/theme-colors';
import { transitionPlan } from '../../packages/client/src/lib/transition-plan';
import { transitionsCatalogue } from '../../packages/client/src/lib/transitions-catalogue';
import { visibleSlideIndexes } from '../../packages/client/src/lib/visible-slide-indexes';
import { exportDeckToPdf } from '../../packages/server/src/slide-pdf';
import { exportDeckToPptx, importPptxToDeck } from '../../packages/server/src/slide-pptx';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// --- Layouts / themes / operations (pure) -----------------------------------
let deck = blankDeck();
deck.title = 'Smoke deck';
const twoContent = createSlideFromLayout('two-content', deck);
assert(
  twoContent.shapes.filter((s) => s.role === 'body').length === 2,
  'two-content layout bodies',
);
const relayout = applyLayoutToSlide(
  {
    ...deck.slides[0]!,
    shapes: deck.slides[0]!.shapes.map((s) => ({
      ...s,
      text: s.role === 'title' ? 'Kept title' : 'Kept body',
    })),
  },
  'title-only',
  deck,
);
assert(relayout.shapes[0]!.text === 'Kept title', 'apply layout preserves title text');
const midnight = SLIDE_THEMES.find((t) => t.name === 'Midnight');
assert(midnight, 'Midnight theme exists');
deck = applyThemeToDeck(deck, midnight);
assert(deck.slides[0]!.background === '#0f172a', 'theme applies background');
assert(deck.slides[0]!.shapes[0]!.color === '#f8fafc', 'theme applies placeholder colour');

const table = makeTableShape(3, 2);
assert(table.table, 'table shape has table data');
table.table.rows[1]![0] = 'Alpha cell';
const chart = makeChartShape();
deck.slides[0]!.transition = makeSlideTransition({
  kind: 'fade',
  durationMs: 900,
  advanceOnClick: true,
  advanceAfterMs: 5000,
});
deck.slides[0]!.shapes.push(
  makeSlideShape({
    kind: 'ellipse',
    name: 'Ellipse',
    x: 2,
    y: 3,
    w: 2.5,
    h: 1.5,
    rotation: 15,
    text: 'Ellipse label',
    fontSize: 18,
    italic: true,
    underline: true,
    strike: true,
    fontFamily: 'Georgia',
    color: '#ffffff',
    fill: '#2563eb',
    lineColor: '#1e3a8a',
    lineWidth: 3,
    dash: 'dash',
    align: 'center',
    valign: 'middle',
    hyperlink: 'https://example.com/slide',
    altText: 'Blue ellipse',
    animation: { effect: 'fade', start: 'on-click', durationMs: 800, delayMs: 0 },
  }),
  makeSlideShape({
    kind: 'triangle',
    name: 'Triangle',
    x: 9,
    y: 1,
    w: 1.5,
    h: 1.2,
    fill: '#16a34a',
  }),
  makeSlideShape({
    kind: 'star',
    name: 'Star',
    x: 11,
    y: 1,
    w: 1.2,
    h: 1.2,
    fill: '#f59e0b',
    hidden: true,
  }),
  table,
  chart,
);
deck.slides[0]!.notes = 'speaker notes survive';
deck.showSlideNumber = true;
deck.slides.push({
  ...createSlideFromLayout('section', deck),
  hidden: true,
  transition: makeSlideTransition({ kind: 'push', durationMs: 600, advanceOnClick: false }),
});
assert(visibleSlideIndexes(deck).join() === '0', 'hidden slide skipped in show');
assert(countSlideTextMatches(deck, 'alpha') === 1, 'find counts table cells');
deck = replaceSlideText(deck, 'Alpha', 'Beta');
assert(countSlideTextMatches(deck, 'Beta cell') === 1, 'replace all in table');
const aligned = alignShapeToSlide(table, deck, 'center');
assert(Math.abs(aligned.x - (deck.widthIn - table.w) / 2) < 0.001, 'align centre to slide');
const arranged = arrangeShape(deck.slides[0]!.shapes, deck.slides[0]!.shapes[0]!.id, 'front');
assert(arranged[arranged.length - 1]!.id === deck.slides[0]!.shapes[0]!.id, 'bring to front');
deck = slideDeckSchema.parse(deck);

// --- PPTX round-trip ---------------------------------------------------------
const bytes = await exportDeckToPptx(deck);
assert(bytes.length > 1000 && bytes.subarray(0, 2).toString() === 'PK', 'export is a pptx zip');
const zip = await JSZip.loadAsync(bytes);
const slide1Xml = await zip.file('ppt/slides/slide1.xml')?.async('string');
assert(slide1Xml?.includes('<p:transition'), 'transition XML injected');
assert(slide1Xml?.includes('advTm="5000"'), 'advance-after timing injected');
assert(slide1Xml?.includes('<p:timing>'), 'animation timing injected');
assert(slide1Xml?.includes('hidden="1"'), 'hidden shape marked');

const back = slideDeckSchema.parse(await importPptxToDeck(bytes, 'smoke.pptx'));
assert(back.slides.length === 2, `expected 2 slides, got ${back.slides.length}`);
const texts = back.slides.flatMap((s) => s.shapes.map((sh) => sh.text));
for (const expected of ['Untitled presentation', 'Ellipse label']) {
  assert(
    texts.some((t) => t.includes(expected)),
    `round-trip lost "${expected}": ${JSON.stringify(texts)}`,
  );
}
const ellipse = back.slides[0]!.shapes.find((s) => s.text.includes('Ellipse'));
assert(ellipse && Math.abs(ellipse.x - 2) < 0.05, 'ellipse geometry lost');
assert(ellipse.underline && ellipse.strike, 'underline/strike round-trip');
assert(ellipse.fontFamily === 'Georgia', `font family round-trip (${ellipse.fontFamily})`);
assert(
  ellipse.hyperlink === 'https://example.com/slide',
  `hyperlink round-trip (${ellipse.hyperlink})`,
);
assert(ellipse.altText === 'Blue ellipse', 'alt text round-trip');
assert(ellipse.animation.effect === 'fade', `animation round-trip (${ellipse.animation.effect})`);
assert(
  back.slides[0]!.shapes.some((s) => s.kind === 'triangle'),
  'triangle kind round-trip',
);
assert(
  back.slides[0]!.shapes.some((s) => s.kind === 'star' && s.hidden),
  'hidden star round-trip',
);
const backTable = back.slides[0]!.shapes.find((s) => s.kind === 'table');
assert(backTable?.table?.rows.flat().includes('Beta cell'), 'table cells round-trip');
const backChart = back.slides[0]!.shapes.find((s) => s.kind === 'chart');
assert(
  backChart?.chart?.series[0]?.values.join() === '4,7,5,9',
  `chart values round-trip (${JSON.stringify(backChart?.chart)})`,
);
assert(backChart.chart.categories.join() === 'Q1,Q2,Q3,Q4', 'chart categories round-trip');
assert(
  back.slides[0]!.notes.includes('speaker notes survive'),
  `notes round-trip (${back.slides[0]!.notes})`,
);
assert(
  back.slides[0]!.transition.kind === 'fade' && back.slides[0]!.transition.advanceAfterMs === 5000,
  'transition round-trip',
);
assert(back.slides[1]!.hidden, 'hidden slide round-trip');
assert(
  back.slides[1]!.transition.kind === 'push' && !back.slides[1]!.transition.advanceOnClick,
  'push transition round-trip',
);

// Old slice-1 deck JSON (no new fields) still parses via defaults.
const legacy = slideDeckSchema.parse({
  title: 'Legacy',
  widthIn: 13.333,
  heightIn: 7.5,
  slides: [
    {
      id: 's1',
      background: '#ffffff',
      notes: '',
      shapes: [
        {
          id: 'a',
          kind: 'text',
          x: 1,
          y: 1,
          w: 5,
          h: 1,
          rotation: 0,
          text: 'Hi',
          fontSize: 24,
          bold: false,
          italic: false,
          color: '#111111',
          fill: 'transparent',
          lineColor: 'transparent',
          align: 'left',
        },
      ],
    },
  ],
});
assert(
  legacy.slides[0]!.transition.kind === 'none' && legacy.theme.name === 'Dockflow',
  'legacy deck defaults',
);

// --- Slice 3: templates / delete / reset / statistics ----------------------
assert(searchSlideTemplates('pitch').length === 1, 'template search');
assert(searchSlideTemplates('business').length >= 3, 'template categories');
const pitch = createDeckFromTemplate('pitch');
assert(pitch.slides.length === 6 && pitch.theme.name === 'Midnight', 'template deck');
assert(
  pitch.slides[1]!.shapes.some((sh) => sh.text === 'The problem'),
  'template content',
);
assert(deleteSlides(pitch, [0, 1]).slides.length === 4, 'delete slides');
assert(
  deleteSlides(
    pitch,
    pitch.slides.map((_, i) => i),
  ).slides.length === 6,
  'delete keeps one',
);
const moved = {
  ...pitch.slides[1]!,
  shapes: pitch.slides[1]!.shapes.map((sh) => ({ ...sh, x: 9 })),
};
const reset = resetSlideToLayout(moved, pitch);
assert(reset.shapes.find((sh) => sh.role === 'title')?.x === 0.7, 'reset restores placeholder');
assert(
  reset.shapes.some((sh) => sh.text === 'The problem'),
  'reset preserves text',
);
const stats = slideStatistics(pitch);
assert(stats.slides === 6 && stats.words > 10 && stats.shapes > 6, 'statistics');

// --- Slice 4: properties / info / inspector / PDF --------------------------
const propsDeck = {
  ...pitch,
  properties: {
    author: 'Ada Lovelace',
    subject: 'Engines',
    keywords: 'math;engines',
    comments: 'Draft for review',
    category: 'Talk',
    status: 'Final draft',
    company: 'Analytical Engines Ltd',
  },
};
const propsBytes = await exportDeckToPptx(propsDeck);
const propsBack = await importPptxToDeck(propsBytes, 'props.pptx');
assert(propsBack.properties.author === 'Ada Lovelace', 'pptx author round-trip');
assert(propsBack.properties.subject === 'Engines', 'pptx subject round-trip');
assert(propsBack.properties.keywords === 'math;engines', 'pptx keywords round-trip');
assert(propsBack.properties.comments === 'Draft for review', 'pptx comments round-trip');
assert(propsBack.properties.category === 'Talk', 'pptx category round-trip');
assert(propsBack.properties.status === 'Final draft', 'pptx status round-trip');
assert(propsBack.properties.company === 'Analytical Engines Ltd', 'pptx company round-trip');
assert(slideDeckInfo(propsDeck).slideCount === 6, 'deck info');
assert(
  inspectSlideDeck(propsDeck).some((f) => f.kind === 'property' && f.count === 7),
  'inspector properties',
);
const pdfBytes = await exportDeckToPdf(propsDeck);
assert(pdfBytes.subarray(0, 4).toString() === '%PDF' && pdfBytes.length > 1000, 'pdf export');

// --- Slice 5: clipboard -----------------------------------------------------
const clipShape = makeSlideShape({ kind: 'rect', text: 'Clip', fill: pitch.theme.accent });
const clipPayload = shapesPayload([clipShape], pitch.theme);
assert(
  parseClipboardPayload(serializeClipboardPayload(clipPayload))?.kind === 'shapes',
  'clipboard payload round-trip',
);
const pastedShapes = pastePayload(pitch, 0, clipPayload);
assert(pastedShapes.deck.slides[0]!.shapes.at(-1)?.text === 'Clip', 'paste shapes');
const pastedSlides = pastePayload(
  pitch,
  0,
  slidesPayload(pitch.slides.slice(0, 2), pitch.theme),
  'destination-theme',
);
assert(
  pastedSlides.deck.slides.length === pitch.slides.length + 2,
  'paste slides between presentations',
);
const picturePaste = pastePayload(pitch, 0, clipPayload, 'picture');
assert(picturePaste.deck.slides[0]!.shapes.at(-1)?.kind === 'image', 'paste as picture');
assert(applyFormat(clipShape, captureFormat({ ...clipShape, bold: true })).bold, 'format painter');
assert(
  moveSlides(pitch, [0, 1], pitch.slides.length).slides.at(-1)?.id === pitch.slides[1]!.id,
  'thumbnail block move',
);

// --- Slice 6: font ----------------------------------------------------------
assert(stepFontSize(24, 1) === 28 && stepFontSize(24, -1) === 20, 'font size ladder');
assert(changeCase('hello brave world', 'capitalize') === 'Hello Brave World', 'change case');
const fontShape = makeSlideShape({
  kind: 'text',
  text: 'Formatted',
  baseline: 'super',
  charSpacingPt: 1.5,
  highlight: '#ffff00',
  caps: 'small',
  textShadow: true,
  fontFamily: 'Papyrus',
});
assert(clearFormatting(fontShape, pitch.theme).baseline === 'none', 'clear formatting');
const fontDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [fontShape] }, ...pitch.slides.slice(1)],
};
assert(missingFonts(fontDeck)[0]?.family === 'Papyrus', 'missing font report');
const fontBack = await importPptxToDeck(await exportDeckToPptx(fontDeck), 'smoke.pptx');
const fontRoundTrip = fontBack.slides[0]!.shapes.find((sh) => sh.text === 'Formatted');
assert(fontRoundTrip?.baseline === 'super', 'pptx superscript round-trip');
assert(fontRoundTrip?.charSpacingPt === 1.5, 'pptx char spacing round-trip');
assert(fontRoundTrip?.highlight === '#ffff00', 'pptx highlight round-trip');
assert(fontRoundTrip?.textShadow === true, 'pptx shadow round-trip');

// --- Slice 7: paragraph -----------------------------------------------------
assert(formatListNumber(4, 'upperRomanPeriod') === 'IV.', 'roman numbering');
const paraShape = makeSlideShape({
  kind: 'text',
  text: 'First\nNested\nSecond',
  listType: 'number',
  numberStyle: 'lowerAlphaParen',
  numberStart: 3,
  listLevels: [0, 1, 0],
  align: 'distributed',
  spaceBeforePt: 6,
  spaceAfterPt: 12,
  lineSpacingMode: 'exact',
  lineSpacingPt: 30,
  columns: 2,
  columnSpacingIn: 0.25,
  textDirection: 'rotate90',
  tabStops: [{ posIn: 2.5, align: 'decimal', leader: 'dot' }],
  indentLeftIn: 0.2,
  bulletColor: '#ff0000',
  bulletSizePct: 150,
});
assert(
  paragraphLines(paraShape)
    .map((l) => l.marker)
    .join(' ') === 'c) c) d)',
  'multilevel markers',
);
const paraDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [paraShape] }, ...pitch.slides.slice(1)],
};
const paraBack = await importPptxToDeck(await exportDeckToPptx(paraDeck), 'smoke.pptx');
const paraRoundTrip = paraBack.slides[0]!.shapes.find((sh) => sh.text.startsWith('First'));
assert(paraRoundTrip?.listType === 'number', 'pptx numbering round-trip');
assert(paraRoundTrip?.numberStyle === 'lowerAlphaParen', 'pptx number style round-trip');
assert(paraRoundTrip?.listLevels[1] === 1, 'pptx list level round-trip');
assert(paraRoundTrip?.align === 'distributed', 'pptx distributed round-trip');
assert(paraRoundTrip?.columns === 2, 'pptx columns round-trip');
assert(paraRoundTrip?.textDirection === 'rotate90', 'pptx text direction round-trip');
assert(paraRoundTrip?.tabStops[0]?.posIn === 2.5, 'pptx tab stop round-trip');
assert(paraRoundTrip?.spaceAfterPt === 12, 'pptx space after round-trip');
const bulletShape = makeSlideShape({
  kind: 'text',
  text: 'Alpha\nBeta',
  listType: 'bullet',
  bulletChar: '➢',
  bulletColor: '#00b050',
  bulletSizePct: 150,
});
const bulletDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [bulletShape] }, ...pitch.slides.slice(1)],
};
const bulletBack = await importPptxToDeck(await exportDeckToPptx(bulletDeck), 'smoke.pptx');
const bulletRoundTrip = bulletBack.slides[0]!.shapes.find((sh) => sh.text.startsWith('Alpha'));
assert(bulletRoundTrip?.listType === 'bullet', 'pptx bullet round-trip');
assert(bulletRoundTrip?.bulletChar === '➢', 'pptx bullet char round-trip');
assert(bulletRoundTrip?.bulletColor === '#00b050', 'pptx bullet colour round-trip');
assert(bulletRoundTrip?.bulletSizePct === 150, 'pptx bullet size round-trip');

// --- Slice 8: drawing -------------------------------------------------------
assert(SHAPE_GALLERY.length > 90, 'shape gallery breadth');
const chevron = {
  ...makeGalleryShape('chevron', pitch.theme),
  text: 'Go',
  ...quickStylePatch('gradient', pitch.theme),
  dash: 'dashDot' as const,
  lineColor: '#111111',
  lineCap: 'round' as const,
  lineJoin: 'bevel' as const,
  arrowEnd: 'stealth' as const,
  shapeShadow: true,
  shapeGlow: true,
  shapeBevel: true,
  shapeRotation3d: 12,
  shapeRotation3dY: -18,
};
const drawAligned = alignShapes(
  [chevron, makeGalleryShape('star5', pitch.theme)],
  [chevron.id],
  'left',
  'slide',
  pitch,
);
assert(drawAligned[0]!.x === 0, 'align to slide');
const spread = distributeShapes(
  [0, 3, 9].map((x, i) => ({ ...makeGalleryShape('rect', pitch.theme), id: `d${i}`, x, w: 2 })),
  ['d0', 'd1', 'd2'],
  'horizontal',
);
assert(spread[1]!.x === 4.5, 'distribute equal gaps');
assert(groupShapes(spread, ['d0', 'd1']).groupId !== '', 'group shapes');
const drawDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [chevron] }, ...pitch.slides.slice(1)],
};
const drawBack = await importPptxToDeck(await exportDeckToPptx(drawDeck), 'smoke.pptx');
const drawRoundTrip = drawBack.slides[0]!.shapes.find((sh) => sh.text === 'Go');
assert(drawRoundTrip?.geometry === 'chevron', 'pptx geometry round-trip');
assert(drawRoundTrip?.fillType === 'gradient', 'pptx gradient round-trip');
assert(drawRoundTrip?.gradientFrom === chevron.gradientFrom, 'pptx gradient stop round-trip');
assert(drawRoundTrip?.dash === 'dashDot', 'pptx dash round-trip');
assert(drawRoundTrip?.lineCap === 'round', 'pptx line cap round-trip');
assert(drawRoundTrip?.lineJoin === 'bevel', 'pptx line join round-trip');
assert(drawRoundTrip?.arrowEnd === 'stealth', 'pptx arrowhead round-trip');
assert(drawRoundTrip?.shapeShadow === true, 'pptx shadow round-trip');
assert(drawRoundTrip?.shapeGlow === true, 'pptx glow round-trip');
assert(drawRoundTrip?.shapeBevel === true, 'pptx bevel round-trip');
assert(drawRoundTrip?.shapeRotation3d === 12, 'pptx 3d rotation round-trip');

// --- Slice 9: editing -------------------------------------------------------
assert(findSlideText(pitch, 'the').length >= 0, 'find runs');
const replaced = replaceSlideMatches(drawDeck, 'Go', 'Stop', { wholeWord: true });
assert(replaced.count === 1, 'replace one/all count');
assert(replaced.deck.slides[0]!.shapes[0]!.text === 'Stop', 'replace applied');
assert(autoCorrectText('teh monday').text === 'The Monday', 'autocorrect');
assert(autoFormatLine('- item').listType === 'bullet', 'autoformat bullet');

// --- Slice 10: insert slides/tables/images ----------------------------------
const insertTable = makeInsertTable(3, 4, pitch);
assert(insertTable.table?.rows[0]?.length === 4, 'insert table grid size');
const drawn = drawnTableShape({ x: 1, y: 1, w: 6, h: 3 }, [0.25], [0.5]);
assert(drawn.table?.colWidthsIn[0] === 1.5, 'drawn table geometry');
const sheet = makeEmbeddedSheetShape(pitch);
assert(evaluateSheetCells(sheet.table?.rows ?? [])[4]![3]! === '49', 'embedded sheet formulas');
assert(searchStockImages('ocean')[0]?.category === 'Nature', 'stock search');
const placeholder = { ...makePicturePlaceholder(pitch), cropLeftPct: 25 };
const replacedPic = replacePicture(placeholder, searchStockImages('ocean')[0]!.dataUrl, 'Ocean');
assert(replacedPic.cropLeftPct === 25 && !replacedPic.picturePlaceholder, 'replace keeps crop');
const album = buildPhotoAlbumDeck(
  [
    {
      dataUrl: replacedPic.imageDataUrl ?? '',
      caption: 'Ocean',
      rotation: 0,
      brightness: 0,
      contrast: 0,
      grayscale: false,
    },
  ],
  { title: 'Album', perSlide: 1, frameShape: 'rounded', captions: true },
);
assert(album.slides.length === 2, 'photo album slides');
const insertDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [drawn, sheet, replacedPic] }, ...pitch.slides.slice(1)],
};
const insertBack = await importPptxToDeck(await exportDeckToPptx(insertDeck), 'smoke.pptx');
const insertBackTable = insertBack.slides[0]!.shapes.find((sh) => sh.kind === 'table');
assert(insertBackTable?.table?.colWidthsIn.length === 2, 'pptx drawn table col widths round-trip');
const backImage = insertBack.slides[0]!.shapes.find((sh) => sh.kind === 'image');
assert(Math.round(backImage?.cropLeftPct ?? 0) === 25, 'pptx picture crop round-trip');

// --- Slice 11: Draw ink -----------------------------------------------------
const pt = (x: number, y: number, t = 0) => ({ x, y, pressure: 0.6, tiltX: 10, tiltY: -5, t });
const stroke = makeInkShape(
  [pt(1, 1, 0), pt(1.5, 1.02, 100), pt(2, 1, 200), pt(3, 1, 400)],
  PEN_PRESETS[0]!,
);
assert(stroke.kind === 'ink' && stroke.inkPoints.length >= 2, 'ink shape');
assert(simplifyInk(stroke.inkPoints, 0.05).length < stroke.inkPoints.length, 'ink simplify');
assert(strokeEraseIds([stroke], 2, 1).includes(stroke.id), 'stroke eraser hit');
assert(
  pointErase(stroke, 2, 1, 0.3).every((sh) => sh.inkPoints.every((q) => Math.abs(q.x - 2) > 0.3)),
  'point eraser splits',
);
assert(
  lassoSelectIds([stroke], [pt(0, 0), pt(4, 0), pt(4, 2), pt(0, 2)]).includes(stroke.id),
  'lasso select',
);
assert(recogniseInk(stroke.inkPoints) === 'line', 'ink to line');
const rectStroke = makeInkShape(
  [pt(1, 1), pt(3, 1), pt(3, 2.5), pt(1, 2.5), pt(1.02, 1.02)],
  PEN_PRESETS[1]!,
);
assert(recogniseInk(rectStroke.inkPoints) === 'rect', 'ink to rect');
assert(inkToShape(rectStroke)?.kind === 'rect', 'ink converted to shape');
const circlePts = Array.from({ length: 25 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  return pt(5 + Math.cos(a), 3 + Math.sin(a) * 0.7, i * 20);
});
assert(recogniseInk(circlePts) === 'ellipse', 'ink to ellipse');
assert(replayDurationMs([stroke]) === 400, 'ink replay duration');
assert(rulerSnap(pt(0, 0), pt(1, 0.1)).angleDeg === 0, 'ruler snaps to 15 degrees');
const inkDeck = {
  ...pitch,
  slides: [{ ...pitch.slides[0]!, shapes: [stroke, rectStroke] }, ...pitch.slides.slice(1)],
};
const inkBack = await importPptxToDeck(await exportDeckToPptx(inkDeck), 'smoke.pptx');
const backInk = inkBack.slides[0]!.shapes.filter((sh) => sh.kind === 'ink');
assert(backInk.length === 2 && backInk[0]!.inkPoints.length >= 2, 'pptx ink custGeom round-trip');

// --- Slice 12: Illustrations + Links ---------------------------------------
assert(searchIcons('chart').length >= 1, 'icon search');
assert(illustrationsCatalogue().smartArt.length === 16, 'smartart catalogue');
const iconShape = makeIconShape('target', pitch, '#dc2626');
const smartShape = makeSmartArtShape('basic-process', pitch);
const chartShape = makeGalleryChartShape('doughnut', pitch);
assert(iconShape?.kind === 'icon' && smartShape?.kind === 'smartart', 'illustration shapes');
if (!chartShape.chart) throw new Error('chart missing');
assert(
  gridToChart(chartToGrid(chartShape.chart), chartShape.chart).series[0]!.values[0]! === 4.3,
  'chart grid round-trip',
);
const linkShape = {
  ...makeZoomShape('zoomSlide', pitch.slides[1]!.id, 'Zoom', pitch),
  screenTip: 'Go there',
};
assert(resolveLink(pitch, linkShape, 0).action === 'slide', 'zoom link resolves');
const illDeck = {
  ...pitch,
  slides: [
    { ...pitch.slides[0], shapes: [iconShape, smartShape, chartShape, linkShape] },
    ...pitch.slides.slice(1),
  ],
};
const illBytes = await exportDeckToPptx(illDeck as never);
const illBack = await importPptxToDeck(illBytes, 'smoke.pptx');
assert(
  illBack.slides[0]!.shapes.some((sh) => sh.kind === 'icon' && sh.iconId === 'target'),
  'pptx icon round-trip',
);
assert(
  illBack.slides[0]!.shapes.some((sh) => sh.kind === 'chart' && sh.chart?.chartType === 'doughnut'),
  'pptx doughnut chart round-trip',
);
assert(
  illBack.slides[0]!.shapes.some((sh) => sh.name.startsWith('SmartArtNode:basic-process')),
  'pptx smartart nodes exported',
);
const illZip = await JSZip.loadAsync(illBytes);
const illSlideXml = await illZip.file('ppt/slides/slide1.xml')?.async('string');
assert(illSlideXml?.includes('tooltip="Go there"') ?? false, 'pptx screentip tooltip exported');

// --- Slice 13: Comments + Text ---------------------------------------------
let commentSlide = addComment(pitch.slides[0]!, { anchor: 'slide', author: 'A', body: 'note' });
commentSlide = replyToComment(commentSlide, commentSlide.comments[0]!.id, 'B', 'reply');
commentSlide = setCommentResolved(commentSlide, commentSlide.comments[0]!.id, true);
assert(
  commentCounts({ ...pitch, slides: [commentSlide] }).resolved === 1,
  'comment thread lifecycle',
);
const textDeck = {
  ...pitch,
  headerFooter: {
    ...pitch.headerFooter,
    slideFooter: true,
    slideFooterText: 'Confidential',
    slideNumber: true,
  },
  slides: [
    {
      ...commentSlide,
      shapes: [
        makeWordArtShape('glow', pitch),
        makeEquationShape('a^2 + b^2 = c^2', pitch),
        makeFieldShape('slideNumber', pitch),
      ],
    },
    ...pitch.slides.slice(1),
  ],
};
assert(
  resolveHeaderFooter(textDeck as never, 1).footerText === 'Confidential',
  'header/footer resolves',
);
const textBytes = await exportDeckToPptx(textDeck as never);
const textBack = await importPptxToDeck(textBytes, 'smoke.pptx');
assert(
  textBack.slides[0]!.shapes.some((sh) => sh.text.includes('a²')),
  'pptx equation professional form exported',
);
assert(
  textBack.slides[0]!.shapes.some((sh) => sh.text.includes('Your text here')),
  'pptx wordart text exported',
);

// --- Slice 14: Media --------------------------------------------------------
assert(classifyMediaSource('https://youtu.be/dQw4w9WgXcQ').playable, 'youtube embed classified');
const mediaDeck = {
  ...pitch,
  slides: [
    {
      ...pitch.slides[0],
      shapes: [
        {
          ...makeMediaShape('video', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', pitch, 'Clip'),
          mediaDurationSec: 30,
          mediaTrimStartSec: 2,
          mediaCaptionsVtt: 'WEBVTT\n\n00:00.000 --> 00:02.000\nHello\n',
          altText: 'Demo clip',
        },
        makeMediaShape('audio', 'data:audio/mpeg;base64,AAAA', pitch, 'Song'),
        makeMediaShape('cameo', '', pitch),
      ],
    },
    ...pitch.slides.slice(1),
  ],
};
assert(mediaInventory(mediaDeck as never).items.length === 3, 'media inventory counts');
assert(
  parseWebVtt(mediaDeck.slides[0]!.shapes[0]!.mediaCaptionsVtt).length === 1,
  'captions parse',
);
const mediaBytes = await exportDeckToPptx(mediaDeck as never);
const mediaZip = await JSZip.loadAsync(mediaBytes);
const mediaXml = await mediaZip.file('ppt/slides/slide1.xml')?.async('string');
assert(mediaXml?.includes('Clip') ?? false, 'pptx media shape exported');

// --- Slice 15: Design -------------------------------------------------------
const designTheme = DESIGN_THEMES[1]!;
assert(themeColors(parseThemeXml(themeToXml(designTheme))).length === 12, 'theme xml round-trip');
const resized = resizeDeck(pitch as never, 10, 7.5, 'fit');
assert(
  resized.widthIn === 10 && resized.slides[0]!.shapes[0]!.w < pitch.slides[0]!.shapes[0]!.w,
  'resize fit scales',
);
assert(
  (
    backgroundCss(backgroundStyleFill(pitch.theme as never, 'accent-gradient')).backgroundImage ??
    ''
  ).includes('linear-gradient'),
  'gradient background css',
);
const idea = designIdeas(pitch as never, 0).find((i) => i.kind === 'theme');
assert(idea !== undefined, 'design idea offered');
assert(
  applyDesignIdea(pitch as never, 0, idea).theme.name === idea.themeName,
  'design idea applies',
);

// --- Slice 16: Transitions --------------------------------------------------
const trCatalogue = transitionsCatalogue();
assert(
  trCatalogue.subtle.length === 12 && trCatalogue.exciting.length === 24,
  'transition catalogue',
);
assert(
  transitionPlan({ ...blankTransition(), kind: 'cube', durationMs: 2000 }, { reducedMotion: true })
    .degraded,
  'reduced motion degrades cube',
);
let trDeck = applyTransition(pitch as never, 0, {
  ...blankTransition(),
  kind: 'morph',
  durationMs: 1500,
  sound: 'whoosh',
  soundLoop: true,
});
trDeck = paintTransition(trDeck as never, 0, 1);
assert(trDeck.slides[1]!.transition.kind === 'morph', 'transition painter copies');
assert(morphPairing(trDeck as never).length === 2, 'morph pairing reported');
const trBytes = await exportDeckToPptx(trDeck as never);
const trZip = await JSZip.loadAsync(trBytes);
const trXml = await trZip.file('ppt/slides/slide1.xml')?.async('string');
assert(trXml?.includes('p14:morph') ?? false, 'pptx morph extension exported');
assert(trXml?.includes('xmlns:mc=') ?? false, 'pptx mc namespace declared');
assert(trXml?.includes('name="whoosh"') ?? false, 'pptx transition sound exported');
const trBack = await importPptxToDeck(trBytes, 'smoke.pptx');
assert(trBack.slides[0]!.transition.kind === 'morph', 'pptx morph round-trip');
assert(trBack.slides[0]!.transition.sound === 'whoosh', 'pptx sound round-trip');
const wipeDeck = applyTransition(pitch as never, 0, {
  ...blankTransition(),
  kind: 'wipe',
  direction: 'bottomRight',
  durationMs: 800,
});
const wipeBack = await importPptxToDeck(await exportDeckToPptx(wipeDeck as never), 'smoke.pptx');
assert(
  wipeBack.slides[0]!.transition.kind === 'wipe' &&
    wipeBack.slides[0]!.transition.direction === 'bottomRight',
  'pptx wipe direction round-trip',
);

// --- Animations (slice 17, §7) ----------------------------------------------
const animCatalogue = animationsCatalogue();
assert(
  animCatalogue.counts.entrance >= 44 &&
    animCatalogue.counts.emphasis >= 24 &&
    animCatalogue.counts.exit === animCatalogue.counts.entrance &&
    animCatalogue.counts.path >= 20,
  'animation catalogue counts',
);
let animSlide = pitch.slides[0]!;
const animShapeId = animSlide.shapes[0]!.id;
animSlide = addAnimation(animSlide as never, animShapeId, 'entrance', 'bounce');
animSlide = addAnimation(animSlide as never, animShapeId, 'emphasis', 'spin');
animSlide = addAnimation(animSlide as never, animShapeId, 'path', 'path-circle');
animSlide = addAnimation(animSlide as never, animShapeId, 'exit', 'fade-out');
assert(animationPane(animSlide as never).length === 4, 'animation pane rows');
assert(clickStepCount(animSlide as never) === 4, 'animation click steps');
const animShape = animSlide.shapes[0];
assert(
  !shapePlayback(animSlide as never, animShape as never, 0).visible,
  'entrance hidden pre-click',
);
assert(
  shapePlayback(animSlide as never, animShape as never, 1).visible,
  'entrance visible at step 1',
);
assert(!shapePlayback(animSlide as never, animShape as never, 4).visible, 'exit hides at step 4');
const painted = paintAnimations(
  animSlide as never,
  animShapeId,
  animSlide.shapes[1]?.id ?? animShapeId,
);
assert(
  effectiveAnimations(painted.shapes[1] as never).length === 4,
  'animation painter copies list',
);
const animDeck = { ...pitch, slides: [animSlide, ...pitch.slides.slice(1)] };
const animBytes = await exportDeckToPptx(animDeck as never);
const animZip = await JSZip.loadAsync(animBytes);
const animXml = await animZip.file('ppt/slides/slide1.xml')?.async('string');
assert(animXml?.includes('presetClass="emph"') ?? false, 'pptx emphasis preset exported');
assert(animXml?.includes('presetClass="path"') ?? false, 'pptx path preset exported');
const animBack = await importPptxToDeck(animBytes, 'smoke.pptx');
const backAnims = effectiveAnimations(animBack.slides[0]!.shapes[0]! as never);
assert(
  backAnims.map((a) => a.category).join(',') === 'entrance,emphasis,path,exit',
  `pptx animation round-trip categories (${backAnims.map((a) => a.category).join(',')})`,
);
assert(backAnims[0]!.effect === 'bounce', 'pptx bounce round-trip');

// --- Slide Show (slice 18, §8) ----------------------------------------------
const showDeck = { ...pitch, slides: pitch.slides.map((sl, i) => ({ ...sl, hidden: i === 1 })) };
assert(
  showSequence(showDeck as never).length === pitch.slides.length - 1,
  'show sequence excludes hidden',
);
const customDeck = createCustomShow(showDeck as never, 'Short', [pitch.slides[0]!.id]);
customDeck.showSettings = normalizeShowSettings({ slidesMode: 'custom', customShowName: 'Short' });
assert(showSequence(customDeck as never).join(',') === '0', 'custom show sequence');
assert(showKeyAction('.') === 'black' && showKeyAction('p', true) === 'pen', 'show key map');
assert(jumpToSlideNumber(showDeck as never, '2') === 1, 'number jump reaches hidden');
const rehearsed = rehearseKeep(showDeck as never, { timings: { 0: 4000 }, totalMs: 4000 });
assert(rehearsed.slides[0]!.transition.advanceAfterMs === 4000, 'rehearse keep writes timing');
assert(
  presenterModel(showDeck as never, 0).total === pitch.slides.length - 1,
  'presenter model total',
);

// --- Record (slice 19, §9) ---------------------------------------------------
let recordDeck = setNarration(showDeck as never, 0, {
  dataUrl: 'data:audio/webm;base64,AA',
  mime: 'audio/webm',
  durationMs: 4000,
});
assert(recordDeck.slides[0]!.transition.advanceAfterMs === 4000, 'narration writes timing');
recordDeck = setCaptions(recordDeck, 0, captionsFromTranscript('Hello. Welcome everyone.', 4000));
const videoPlan = exportVideoPlan(recordDeck);
assert(videoPlan.slides[0]!.durationMs === 4000, 'export plan uses recorded timing');
assert(videoPlan.captionsWebVtt.includes('Hello.'), 'export plan caption track');
assert(recordSummary(recordDeck).includes('1/'), 'record summary narrated count');
assert(
  clearNarration(recordDeck, 0).slides[0]!.recording.narrationDataUrl === '',
  'clear narration on slide',
);

// --- Layouts/Masters/Themes (slice 22, §12) ---------------------------------
let masterDeck = ensureMasters(pitch as never);
assert(masterDeck.masters[0]!.layouts.length === 11, 'default master has 11 layouts');
masterDeck = insertLayout(masterDeck, masterDeck.masters[0]!.id, 'Smoke layout');
const smokeLayoutId = masterDeck.masters[0]!.layouts.at(-1)?.id ?? '';
const masterSlide = createSlideFromLayoutDef(masterDeck, masterDeck.masters[0]!.id, smokeLayoutId);
assert(masterSlide.layoutId === smokeLayoutId, 'slide created from custom layout');
masterDeck = applyMaster(
  { ...masterDeck, slides: [masterSlide, ...masterDeck.slides.slice(1)] },
  masterDeck.masters[0]!.id,
  null,
);
assert(mastersSummary(masterDeck).masters[0]!.slideCount >= 1, 'master summary slide count');
const masterBytes = await exportDeckToPptx(masterDeck as never);
assert(masterBytes.length > 0, 'master deck exports pptx');

console.log(
  `slide-smoke ok: ${bytes.length} bytes, ${back.slides.length} slides, shapes=${back.slides[0]!.shapes.length}, table+chart+transition+animation+notes round-trip`,
);

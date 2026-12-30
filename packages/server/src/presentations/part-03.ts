/** presentations router procedures, part 3 of 4 — merged by ../presentations.ts. */

import { addGuide } from '@dockflow/client/lib/add-guide';
import { addRecordStroke } from '@dockflow/client/lib/add-record-stroke';
import { addSection } from '@dockflow/client/lib/add-section';
import { applyBackgroundFill } from '@dockflow/client/lib/apply-background-fill';
import { applyColorVariant } from '@dockflow/client/lib/apply-color-variant';
import { applyDesignIdea } from '@dockflow/client/lib/apply-design-idea';
import { applyThemeScope } from '@dockflow/client/lib/apply-theme-scope';
import { applyTransition } from '@dockflow/client/lib/apply-transition';
import { applyTransitionToAll } from '@dockflow/client/lib/apply-transition-to-all';
import { applyTransitionToSection } from '@dockflow/client/lib/apply-transition-to-section';
import { backgroundStyleFill } from '@dockflow/client/lib/background-style-fill';
import { breakMediaLink } from '@dockflow/client/lib/break-media-link';
import { captionAt } from '@dockflow/client/lib/caption-at';
import { captionsFromTranscript } from '@dockflow/client/lib/captions-from-transcript';
import { classifyMediaSource } from '@dockflow/client/lib/classify-media-source';
import { clearNarration } from '@dockflow/client/lib/clear-narration';
import { clearRecordInk } from '@dockflow/client/lib/clear-record-ink';
import { clearRecordTiming } from '@dockflow/client/lib/clear-record-timing';
import { clearTimings } from '@dockflow/client/lib/clear-timings';
import { copyCustomShow } from '@dockflow/client/lib/copy-custom-show';
import { createCustomShow } from '@dockflow/client/lib/create-custom-show';
import { deleteGuide } from '@dockflow/client/lib/delete-guide';
import { designCatalogue } from '@dockflow/client/lib/design-catalogue';
import { designIdeas } from '@dockflow/client/lib/design-ideas';
import { editCaption } from '@dockflow/client/lib/edit-caption';
import { editCustomShow } from '@dockflow/client/lib/edit-custom-show';
import { exportVideoPlan } from '@dockflow/client/lib/export-video-plan';
import { mediaInventory } from '@dockflow/client/lib/media-inventory';
import { morphPairing } from '@dockflow/client/lib/morph-pairing';
import { moveGuide } from '@dockflow/client/lib/move-guide';
import { moveSection } from '@dockflow/client/lib/move-section';
import { moveSlide } from '@dockflow/client/lib/move-slide';
import { normalizeRecordSettings } from '@dockflow/client/lib/normalize-record-settings';
import { normalizeShowSettings } from '@dockflow/client/lib/normalize-show-settings';
import { normalizeTransition } from '@dockflow/client/lib/normalize-transition';
import { normalizeViewSettings } from '@dockflow/client/lib/normalize-view-settings';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { outlineDemote } from '@dockflow/client/lib/outline-demote';
import { outlineLines } from '@dockflow/client/lib/outline-lines';
import { outlinePromote } from '@dockflow/client/lib/outline-promote';
import { paintTransition } from '@dockflow/client/lib/paint-transition';
import { parseThemeXml } from '@dockflow/client/lib/parse-theme-xml';
import { parseWebVtt } from '@dockflow/client/lib/parse-web-vtt';
import { playbackPlan } from '@dockflow/client/lib/playback-plan';
import { presenterModel } from '@dockflow/client/lib/presenter-model';
import { recolourGuide } from '@dockflow/client/lib/recolour-guide';
import { recordCatalogue } from '@dockflow/client/lib/record-catalogue';
import { recordSummary } from '@dockflow/client/lib/record-summary';
import { rehearseKeep } from '@dockflow/client/lib/rehearse-keep';
import { removeCustomShow } from '@dockflow/client/lib/remove-custom-show';
import { removeSection } from '@dockflow/client/lib/remove-section';
import { removeTransition } from '@dockflow/client/lib/remove-transition';
import { renameSection } from '@dockflow/client/lib/rename-section';
import { resetSlideBackground } from '@dockflow/client/lib/reset-slide-background';
import { resizeDeck } from '@dockflow/client/lib/resize-deck';
import { sectionList } from '@dockflow/client/lib/section-list';
import { setCaptions } from '@dockflow/client/lib/set-captions';
import { setNarration } from '@dockflow/client/lib/set-narration';
import { setSectionCollapsed } from '@dockflow/client/lib/set-section-collapsed';
import { setShapeGrayscale } from '@dockflow/client/lib/set-shape-grayscale';
import { showCatalogue } from '@dockflow/client/lib/show-catalogue';
import { showSequence } from '@dockflow/client/lib/show-sequence';
import { showSummary } from '@dockflow/client/lib/show-summary';
import {
  addAnimation,
  animationPane,
  animationsCatalogue,
  animationTags,
  animationTimingSummary,
  changeAnimation,
  copyAnimationsToSlide,
  paintAnimations,
  patchAnimation,
  removeAllAnimations,
  removeAnimation,
  reorderAnimation,
  shapePlayback,
} from '@dockflow/client/lib/slide-animations';
import { DESIGN_THEMES } from '@dockflow/client/lib/slide-design';
import { saveCustomTheme } from '@dockflow/client/lib/slide-design-save-custom-theme';
import { themeToXml } from '@dockflow/client/lib/slide-design-theme-to-xml';
import { masterCatalogue } from '@dockflow/client/lib/slide-masters';
import {
  slideAnimationEntrySchema,
  slideBackgroundFillSchema,
  slideCaptionCueSchema,
  slideDeckSchema,
  slideRecordSettingsSchema,
  slideRecordStrokeSchema,
  slideReviewSettingsSchema,
  slideShapeSchema,
  slideShowSettingsSchema,
  slideThemeSchema,
  slideTransitionSchema,
  slideViewSettingsSchema,
} from '@dockflow/client/lib/slide-model';
import {
  accessibilityCheck,
  addAutoCorrect,
  addToDictionary,
  applyAutoCorrect,
  changeSpelling,
  checkSpelling,
  cleanDocument,
  deleteReviewComment,
  deleteReviewInk,
  editorCheck,
  endReview,
  fixReadingOrder,
  ignoreWord,
  newReviewComment,
  nextComment,
  normalizeReviewSettings,
  resolveAllRevisions,
  resolveRevision,
  reviewCatalogue,
  reviewStatistics,
  reviewSummary,
  setAltText,
  startCompare,
  thesaurusLookup,
  translateDeck,
  translateText,
} from '@dockflow/client/lib/slide-review';
import { GRAYSCALE_SETTINGS } from '@dockflow/client/lib/slide-view';
import { sorterCells } from '@dockflow/client/lib/sorter-cells';
import { statusBarModel } from '@dockflow/client/lib/status-bar-model';
import { svgToShapes } from '@dockflow/client/lib/svg-to-shapes';
import { transitionPlan } from '@dockflow/client/lib/transition-plan';
import { transitionSummary } from '@dockflow/client/lib/transition-summary';
import { transitionsCatalogue } from '@dockflow/client/lib/transitions-catalogue';
import { viewCatalogue } from '@dockflow/client/lib/view-catalogue';
import { viewSummary } from '@dockflow/client/lib/view-summary';
import { zoomLinks } from '@dockflow/client/lib/zoom-links';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { protectedProcedure } from '../procedure';

export const presentationsProceduresPart03 = {
  /** Media operation (slice 14): classify/plan/captions/inventory/break-link/svg. */
  mediaOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        shape: slideShapeSchema.optional(),
        source: z.string().max(500_000).default(''),
        atSec: z.number().min(0).max(86_400).default(0),
      }),
    )
    .query(({ input }) => {
      const cues = input.shape ? parseWebVtt(input.shape.mediaCaptionsVtt) : [];
      return {
        classification: input.source ? classifyMediaSource(input.source) : null,
        plan: input.shape ? playbackPlan(input.shape) : null,
        cues,
        captionAt: captionAt(cues, input.atSec),
        inventory: mediaInventory(input.deck),
        brokenLink: input.shape ? breakMediaLink(input.shape) : null,
        svgShapes: input.source.includes('<svg') ? svgToShapes(input.source, input.deck) : [],
      };
    }),
  /** Design catalogue (slice 15): themes, variants, sizes, patterns. */
  designCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => designCatalogue()),
  /** Design operation (slice 15): theme/variant/size/background/idea. */
  designOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'applyTheme',
            'colorVariant',
            'backgroundStyle',
            'resize',
            'background',
            'resetBackground',
            'idea',
            'saveCustomTheme',
            'themeXml',
            'ideas',
          ])
          .default('ideas'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        themeName: z.string().max(100).default(''),
        theme: slideThemeSchema.optional(),
        variantId: z.string().max(64).default(''),
        widthIn: z.number().min(1).max(30).default(13.333),
        heightIn: z.number().min(1).max(30).default(7.5),
        resizeMode: z.enum(['maximize', 'fit', 'none']).default('fit'),
        fill: slideBackgroundFillSchema.optional(),
        ideaId: z.string().max(100).default(''),
        seed: z.number().int().min(0).max(10_000).default(0),
      }),
    )
    .mutation(({ input }) => {
      const deck = input.deck;
      const slide = deck.slides[input.slideIndex] ?? deck.slides[0]!;
      const ideas = designIdeas(deck, input.slideIndex, input.seed);
      let next = deck;
      if (input.op === 'applyTheme') {
        const theme =
          input.theme ??
          DESIGN_THEMES.find((t) => t.name === input.themeName) ??
          deck.customThemes.find((t) => t.name === input.themeName);
        if (theme) next = applyThemeScope(deck, theme, null);
      } else if (input.op === 'colorVariant')
        next = applyThemeScope(deck, applyColorVariant(deck.theme, input.variantId), null);
      else if (input.op === 'backgroundStyle')
        next = applyBackgroundFill(deck, backgroundStyleFill(deck.theme, input.variantId), null);
      else if (input.op === 'resize')
        next = resizeDeck(deck, input.widthIn, input.heightIn, input.resizeMode);
      else if (input.op === 'background' && input.fill)
        next = applyBackgroundFill(deck, input.fill, [slide.id]);
      else if (input.op === 'resetBackground') next = resetSlideBackground(deck, slide.id);
      else if (input.op === 'idea') {
        const idea = ideas.find((i) => i.id === input.ideaId);
        if (idea) next = applyDesignIdea(deck, input.slideIndex, idea);
      } else if (input.op === 'saveCustomTheme') next = saveCustomTheme(deck, input.themeName);
      return { deck: next, ideas, themeXml: themeToXml(next.theme) };
    }),
  /** Import .thmx/.potx/theme XML (slice 15): server unzips + parses. */
  importTheme: protectedProcedure
    .input(
      z.object({
        fileBase64: z.string().max(24_000_000).default(''),
        name: z.string().max(200).default('Imported theme'),
      }),
    )
    .mutation(async ({ input }) => {
      const bytes = decodeBase64WithCap(input.fileBase64, 16_000_000);
      const text = bytes.toString('utf8');
      if (text.includes('clrScheme')) return { theme: parseThemeXml(text, input.name) };
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(bytes);
      const candidates = Object.keys(zip.files).filter(
        (path) => path.endsWith('.xml') && path.includes('theme'),
      );
      for (const path of candidates) {
        const xml = await zip.file(path)?.async('string');
        if (xml?.includes('clrScheme')) return { theme: parseThemeXml(xml, input.name) };
      }
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'No theme found in file' });
    }),
  /** Transitions catalogue (slice 16): subtle + exciting kinds, sounds. */
  transitionsCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => transitionsCatalogue()),
  /** Transition operation (slice 16): apply/remove/paint/all/section/plan. */
  transitionOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum(['apply', 'remove', 'paint', 'applyAll', 'applySection', 'plan', 'pairing'])
          .default('plan'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        toIndex: z.number().int().min(0).max(500).default(0),
        transition: slideTransitionSchema.optional(),
        reducedMotion: z.boolean().default(false),
      }),
    )
    .mutation(({ input }) => {
      const deck = input.deck;
      const current =
        input.transition ??
        deck.slides[input.slideIndex]?.transition ??
        slideTransitionSchema.parse({});
      let next = deck;
      if (input.op === 'apply') next = applyTransition(deck, input.slideIndex, current);
      else if (input.op === 'remove') next = removeTransition(deck, input.slideIndex);
      else if (input.op === 'paint') next = paintTransition(deck, input.slideIndex, input.toIndex);
      else if (input.op === 'applyAll') next = applyTransitionToAll(deck, current);
      else if (input.op === 'applySection')
        next = applyTransitionToSection(deck, input.slideIndex, current);
      return {
        deck: next,
        transition: normalizeTransition(current),
        plan: transitionPlan(current, {
          reducedMotion: input.reducedMotion || deck.transitionReducedMotion,
        }),
        summary: transitionSummary(current),
        pairing: morphPairing(next),
      };
    }),
  /** Animations catalogue (slice 17): entrance/emphasis/exit/path. */
  animationsCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => animationsCatalogue()),
  /** Animation operation (slice 17): add/change/remove/reorder/
   * painter/copy/plan/pane on a deck slide. */
  animationOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'add',
            'change',
            'patch',
            'remove',
            'removeAllObject',
            'removeAllSlide',
            'reorder',
            'paint',
            'copyToSlide',
            'plan',
            'pane',
          ])
          .default('pane'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        toSlideIndex: z.number().int().min(0).max(500).default(0),
        shapeId: z.string().max(64).default(''),
        toShapeId: z.string().max(64).default(''),
        entryId: z.string().max(64).default(''),
        category: z.enum(['entrance', 'emphasis', 'exit', 'path']).default('entrance'),
        effect: z.string().max(64).default('fade'),
        delta: z.union([z.literal(-1), z.literal(1)]).default(1),
        step: z.number().int().min(0).max(999).default(0),
        patch: slideAnimationEntrySchema.partial().optional(),
      }),
    )
    .mutation(({ input }) => {
      const slide = input.deck.slides[input.slideIndex];
      if (!slide) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No such slide' });
      let nextSlide = slide;
      if (input.op === 'add')
        nextSlide = addAnimation(slide, input.shapeId, input.category, input.effect);
      else if (input.op === 'change')
        nextSlide = changeAnimation(
          slide,
          input.shapeId,
          input.entryId,
          input.category,
          input.effect,
        );
      else if (input.op === 'patch' && input.patch)
        nextSlide = patchAnimation(slide, input.shapeId, input.entryId, omitUndefined(input.patch));
      else if (input.op === 'remove')
        nextSlide = removeAnimation(slide, input.shapeId, input.entryId);
      else if (input.op === 'removeAllObject')
        nextSlide = removeAllAnimations(slide, input.shapeId);
      else if (input.op === 'removeAllSlide') nextSlide = removeAllAnimations(slide);
      else if (input.op === 'reorder')
        nextSlide = reorderAnimation(slide, input.shapeId, input.entryId, input.delta);
      else if (input.op === 'paint')
        nextSlide = paintAnimations(slide, input.shapeId, input.toShapeId);
      let deck = {
        ...input.deck,
        slides: input.deck.slides.map((sl, i) => (i === input.slideIndex ? nextSlide : sl)),
      };
      if (input.op === 'copyToSlide')
        deck = copyAnimationsToSlide(deck, input.slideIndex, input.toSlideIndex, input.shapeId);
      const shape = nextSlide.shapes.find((sh) => sh.id === input.shapeId);
      return {
        deck,
        pane: animationPane(nextSlide),
        tags: animationTags(nextSlide),
        timing: animationTimingSummary(nextSlide),
        playback: shape ? shapePlayback(nextSlide, shape, input.step) : null,
      };
    }),
  /** Slide Show catalogue (slice 18): types, modes, tools. */
  showCatalogue: protectedProcedure.input(z.object({}).default({})).query(() => showCatalogue()),
  /** Slide Show operation (slice 18): settings/custom shows/sequence/
   * rehearse/presenter on a deck. */
  showOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'customCreate',
            'customEdit',
            'customCopy',
            'customRemove',
            'sequence',
            'rehearseKeep',
            'clearTimings',
            'presenter',
          ])
          .default('sequence'),
        settings: slideShowSettingsSchema.partial().optional(),
        name: z.string().max(100).default(''),
        slideIds: z.array(z.string().max(64)).max(500).default([]),
        slideIndex: z.number().int().min(0).max(500).default(0),
        timings: z.record(z.string(), z.number().min(0).max(3_600_000)).default({}),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          showSettings: normalizeShowSettings({
            ...deck.showSettings,
            ...omitUndefined(input.settings),
          }),
        };
      else if (input.op === 'customCreate')
        deck = createCustomShow(deck, input.name, input.slideIds);
      else if (input.op === 'customEdit') deck = editCustomShow(deck, input.name, input.slideIds);
      else if (input.op === 'customCopy') deck = copyCustomShow(deck, input.name);
      else if (input.op === 'customRemove') deck = removeCustomShow(deck, input.name);
      else if (input.op === 'rehearseKeep')
        deck = rehearseKeep(deck, {
          timings: Object.fromEntries(
            Object.entries(input.timings).map(([k, v]) => [Number(k), v]),
          ),
          totalMs: Object.values(input.timings).reduce((a, b) => a + b, 0),
        });
      else if (input.op === 'clearTimings') deck = clearTimings(deck);
      return {
        deck,
        sequence: showSequence(deck),
        summary: showSummary(deck),
        presenter: presenterModel(deck, Math.min(input.slideIndex, deck.slides.length - 1)),
      };
    }),
  /** Record catalogue (slice 19): qualities, formats, cameo corners. */
  recordCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => recordCatalogue()),
  /** Record operation (slice 19): narration/timings/ink/captions/
   * settings/export plan on a deck. */
  recordOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'setNarration',
            'clearNarration',
            'clearAllNarration',
            'clearTiming',
            'clearAllTimings',
            'addInk',
            'clearInk',
            'captions',
            'editCaption',
            'exportPlan',
          ])
          .default('exportPlan'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideRecordSettingsSchema.partial().optional(),
        narrationDataUrl: z.string().max(12_000_000).default(''),
        narrationMime: z.string().max(100).default(''),
        narrationDurationMs: z.number().min(0).max(3_600_000).default(0),
        stroke: slideRecordStrokeSchema.optional(),
        transcript: z.string().max(50_000).default(''),
        captions: z.array(slideCaptionCueSchema).max(1_000).optional(),
        cueIndex: z.number().int().min(0).max(1_000).default(0),
        cueText: z.string().max(500).default(''),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          recordSettings: normalizeRecordSettings({
            ...deck.recordSettings,
            ...omitUndefined(input.settings),
          }),
        };
      else if (input.op === 'setNarration')
        deck = setNarration(deck, i, {
          dataUrl: input.narrationDataUrl,
          mime: input.narrationMime,
          durationMs: input.narrationDurationMs,
        });
      else if (input.op === 'clearNarration') deck = clearNarration(deck, i);
      else if (input.op === 'clearAllNarration') deck = clearNarration(deck);
      else if (input.op === 'clearTiming') deck = clearRecordTiming(deck, i);
      else if (input.op === 'clearAllTimings') deck = clearRecordTiming(deck);
      else if (input.op === 'addInk' && input.stroke) deck = addRecordStroke(deck, i, input.stroke);
      else if (input.op === 'clearInk') deck = clearRecordInk(deck, i);
      else if (input.op === 'captions')
        deck = setCaptions(
          deck,
          i,
          input.captions ??
            captionsFromTranscript(input.transcript, deck.slides[i]!.recording.narrationDurationMs),
        );
      else if (input.op === 'editCaption')
        deck = editCaption(deck, i, input.cueIndex, input.cueText);
      return { deck, plan: exportVideoPlan(deck), summary: recordSummary(deck) };
    }),
  /** Review catalogue (slice 20): languages, revision kinds, checks. */
  reviewCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => reviewCatalogue()),
  /** Review operation (slice 20): proofing/accessibility/translate/
   * comments/compare/ink/restrict/editor/inspect on a deck. */
  reviewOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        otherDeck: slideDeckSchema.optional(),
        op: z
          .enum([
            'settings',
            'spell',
            'change',
            'changeAll',
            'ignoreAll',
            'dictionary',
            'autocorrect',
            'applyAutoCorrect',
            'thesaurus',
            'stats',
            'accessibility',
            'altText',
            'readingOrder',
            'translate',
            'translateDeck',
            'newComment',
            'deleteComment',
            'nextComment',
            'compare',
            'accept',
            'reject',
            'acceptAll',
            'rejectAll',
            'endReview',
            'deleteInk',
            'deleteAllInk',
            'editor',
            'clean',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideReviewSettingsSchema.partial().optional(),
        word: z.string().max(200).default(''),
        replacement: z.string().max(500).default(''),
        text: z.string().max(20_000).default(''),
        author: z.string().max(200).default('Reviewer'),
        body: z.string().max(4_000).default(''),
        commentId: z.string().max(64).default(''),
        revisionId: z.string().max(64).default(''),
        shapeId: z.string().max(64).default(''),
        from: z.string().max(35).default('en'),
        to: z.string().max(35).default('cs'),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          reviewSettings: normalizeReviewSettings({
            ...deck.reviewSettings,
            ...omitUndefined(input.settings),
          }),
        };
      else if (input.op === 'change')
        deck = changeSpelling(deck, input.word, input.replacement, false);
      else if (input.op === 'changeAll')
        deck = changeSpelling(deck, input.word, input.replacement, true);
      else if (input.op === 'ignoreAll') deck = ignoreWord(deck, input.word, true);
      else if (input.op === 'dictionary') deck = addToDictionary(deck, input.word);
      else if (input.op === 'autocorrect')
        deck = addAutoCorrect(deck, input.word, input.replacement);
      else if (input.op === 'applyAutoCorrect') deck = applyAutoCorrect(deck);
      else if (input.op === 'altText') deck = setAltText(deck, i, input.shapeId, input.text);
      else if (input.op === 'readingOrder') deck = fixReadingOrder(deck, i);
      else if (input.op === 'translateDeck') deck = translateDeck(deck, input.from, input.to);
      else if (input.op === 'newComment')
        deck = newReviewComment(deck, i, input.author, input.body, input.shapeId);
      else if (input.op === 'deleteComment') deck = deleteReviewComment(deck, i, input.commentId);
      else if (input.op === 'compare' && input.otherDeck)
        deck = startCompare(deck, input.otherDeck, input.author);
      else if (input.op === 'accept') deck = resolveRevision(deck, input.revisionId, true);
      else if (input.op === 'reject') deck = resolveRevision(deck, input.revisionId, false);
      else if (input.op === 'acceptAll') deck = resolveAllRevisions(deck, true);
      else if (input.op === 'rejectAll') deck = resolveAllRevisions(deck, false);
      else if (input.op === 'endReview') deck = endReview(deck);
      else if (input.op === 'deleteInk') deck = deleteReviewInk(deck, i);
      else if (input.op === 'deleteAllInk') deck = deleteReviewInk(deck);
      else if (input.op === 'clean') deck = cleanDocument(deck);
      return {
        deck,
        summary: reviewSummary(deck),
        spelling: checkSpelling(deck),
        accessibility: accessibilityCheck(deck),
        statistics: reviewStatistics(deck),
        editor: editorCheck(deck),
        thesaurus: input.word ? thesaurusLookup(input.word) : null,
        translated: input.text ? translateText(input.text, input.from, input.to) : '',
        nextComment: nextComment(deck, i, 1),
      };
    }),
  /** View catalogue (slice 21): modes, zoom presets, grayscale settings. */
  viewCatalogue: protectedProcedure.input(z.object({}).default({})).query(() => viewCatalogue()),
  /** View operation (slice 21): modes/outline/guides/sections/zoom/
   * colour on a deck. */
  viewOp: protectedProcedure
    .input(
      z.object({
        deck: slideDeckSchema,
        op: z
          .enum([
            'settings',
            'outlinePromote',
            'outlineDemote',
            'moveSlide',
            'guideAdd',
            'guideMove',
            'guideDelete',
            'guideColour',
            'sectionAdd',
            'sectionRename',
            'sectionRemove',
            'sectionRemoveSlides',
            'sectionMove',
            'sectionCollapse',
            'grayscale',
            'summary',
          ])
          .default('summary'),
        slideIndex: z.number().int().min(0).max(500).default(0),
        settings: slideViewSettingsSchema.partial().optional(),
        shapeId: z.string().max(64).default(''),
        lineIndex: z.number().int().min(0).max(500).default(0),
        toIndex: z.number().int().min(0).max(500).default(0),
        guideId: z.string().max(64).default(''),
        orientation: z.enum(['horizontal', 'vertical']).default('vertical'),
        positionIn: z.number().min(-20).max(40).default(0),
        color: z.string().max(32).default('#ff0000'),
        section: z.string().max(100).default(''),
        sectionTo: z.string().max(100).default(''),
        direction: z.union([z.literal(1), z.literal(-1)]).default(1),
        collapse: z.boolean().default(true),
        grayscale: z.enum(GRAYSCALE_SETTINGS).default('automatic'),
      }),
    )
    .mutation(({ input }) => {
      let deck = input.deck;
      const i = Math.min(input.slideIndex, deck.slides.length - 1);
      if (input.op === 'settings' && input.settings)
        deck = {
          ...deck,
          viewSettings: normalizeViewSettings({ ...deck.viewSettings, ...input.settings }),
        };
      else if (input.op === 'outlinePromote')
        deck = outlinePromote(deck, i, input.shapeId, input.lineIndex);
      else if (input.op === 'outlineDemote')
        deck = outlineDemote(deck, i, input.shapeId, input.lineIndex);
      else if (input.op === 'moveSlide') deck = moveSlide(deck, i, input.toIndex);
      else if (input.op === 'guideAdd')
        deck = addGuide(deck, input.orientation, input.positionIn, input.color);
      else if (input.op === 'guideMove') deck = moveGuide(deck, input.guideId, input.positionIn);
      else if (input.op === 'guideDelete') deck = deleteGuide(deck, input.guideId);
      else if (input.op === 'guideColour') deck = recolourGuide(deck, input.guideId, input.color);
      else if (input.op === 'sectionAdd') deck = addSection(deck, i, input.section);
      else if (input.op === 'sectionRename')
        deck = renameSection(deck, input.section, input.sectionTo);
      else if (input.op === 'sectionRemove') deck = removeSection(deck, input.section, false);
      else if (input.op === 'sectionRemoveSlides') deck = removeSection(deck, input.section, true);
      else if (input.op === 'sectionMove') deck = moveSection(deck, input.section, input.direction);
      else if (input.op === 'sectionCollapse')
        deck = setSectionCollapsed(deck, input.section, input.collapse);
      else if (input.op === 'grayscale')
        deck = setShapeGrayscale(deck, i, input.shapeId, input.grayscale);
      return {
        deck,
        summary: viewSummary(deck),
        outline: outlineLines(deck),
        sorter: sorterCells(deck),
        sections: sectionList(deck),
        zoomLinks: zoomLinks(deck),
        statusBar: statusBarModel(deck, i),
      };
    }),
  /** Masters catalogue (slice 22): placeholder types, layouts, styles. */
  masterCatalogue: protectedProcedure
    .input(z.object({}).default({}))
    .query(() => masterCatalogue()),
};

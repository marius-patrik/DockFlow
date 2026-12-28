/** Slide deck model shared by client editor and server PPTX conversion.
 * Coordinates are inches, origin top-left (the PPTX unit).
 * Every field added after slice 1 carries a zod default, so decks saved
 * by older builds (Postgres JSON / localStorage) parse unchanged. */

/** Split into declaration parts under ./slide-model/ so no single file is a god-file. */
export {
  slideAnimationSchema,
  slideAnimationEntrySchema,
  slideTableSchema,
  slideChartSchema,
  slideShapeSchema,
  TRANSITION_KINDS,
  slideTransitionSchema,
  slideLayoutSchema,
  slideCommentSchema,
  slideHeaderFooterSchema,
  slideBackgroundFillSchema,
  slideThemeSchema,
  slideCaptionCueSchema,
  slideRecordStrokeSchema,
} from './slide-model/part-01';
export type {
  SlideShape,
  SlideAnimationEntry,
  TransitionKind,
  SlideTransition,
  SlideLayout,
  SlideComment,
  SlideBackgroundFill,
  SlideTheme,
  SlideCaptionCue,
  SlideRecordStroke,
} from './slide-model/part-01';
export {
  slideRecordingSchema,
  slideRecordSettingsSchema,
  slideReviewSettingsSchema,
  slideReviewRevisionSchema,
  slideGuideSchema,
  slideViewSettingsSchema,
  slidePlaceholderTypeSchema,
  slidePlaceholderSchema,
  slideLayoutDefSchema,
  slideMasterTextStyleSchema,
  slideDefaultStyleSchema,
  slideMasterSchema,
  slideHandoutMasterSchema,
  slideNotesMasterSchema,
  slideSchema,
  slidePropertiesSchema,
  slideShowSettingsSchema,
  slideDeckSchema,
  newSlideId,
  makeSlideShape,
  blankSlide,
  blankDeck,
} from './slide-model/part-02';
export type {
  SlideRecordSettings,
  SlideReviewSettings,
  SlideReviewRevision,
  SlideGuide,
  SlideViewSettings,
  SlidePlaceholderType,
  SlidePlaceholder,
  SlideLayoutDef,
  SlideMaster,
  Slide,
  SlideShowSettings,
  SlideDeck,
} from './slide-model/part-02';

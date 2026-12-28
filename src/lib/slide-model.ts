/** Slide deck model shared by client editor and server PPTX conversion.
 * Coordinates are inches, origin top-left (the PPTX unit).
 * Every field added after slice 1 carries a zod default, so decks saved
 * by older builds (Postgres JSON / localStorage) parse unchanged. */

export type {
  SlideAnimationEntry,
  SlideBackgroundFill,
  SlideCaptionCue,
  SlideComment,
  SlideLayout,
  SlideRecordStroke,
  SlideShape,
  SlideTheme,
  SlideTransition,
  TransitionKind,
} from './slide-model/part-01';
/** Split into declaration parts under ./slide-model/ so no single file is a god-file. */
export {
  slideAnimationEntrySchema,
  slideAnimationSchema,
  slideBackgroundFillSchema,
  slideCaptionCueSchema,
  slideChartSchema,
  slideCommentSchema,
  slideHeaderFooterSchema,
  slideLayoutSchema,
  slideRecordStrokeSchema,
  slideShapeSchema,
  slideTableSchema,
  slideThemeSchema,
  slideTransitionSchema,
  TRANSITION_KINDS,
} from './slide-model/part-01';
export type {
  Slide,
  SlideDeck,
  SlideGuide,
  SlideLayoutDef,
  SlideMaster,
  SlidePlaceholder,
  SlidePlaceholderType,
  SlideRecordSettings,
  SlideReviewRevision,
  SlideReviewSettings,
  SlideShowSettings,
  SlideViewSettings,
} from './slide-model/part-02';
export {
  blankDeck,
  blankSlide,
  makeSlideShape,
  newSlideId,
  slideDeckSchema,
  slideDefaultStyleSchema,
  slideGuideSchema,
  slideHandoutMasterSchema,
  slideLayoutDefSchema,
  slideMasterSchema,
  slideMasterTextStyleSchema,
  slideNotesMasterSchema,
  slidePlaceholderSchema,
  slidePlaceholderTypeSchema,
  slidePropertiesSchema,
  slideRecordingSchema,
  slideRecordSettingsSchema,
  slideReviewRevisionSchema,
  slideReviewSettingsSchema,
  slideSchema,
  slideShowSettingsSchema,
  slideViewSettingsSchema,
} from './slide-model/part-02';

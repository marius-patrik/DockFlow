/** Slide deck model shared by client editor and server PPTX conversion.
 * Coordinates are inches, origin top-left (the PPTX unit).
 * Every field added after slice 1 carries a zod default, so decks saved
 * by older builds (Postgres JSON / localStorage) parse unchanged. */

export { blankDeck } from './slide-model/blank-deck';
export { blankSlide } from './slide-model/blank-slide';
export { makeSlide } from './slide-model/make-slide';
export { makeSlideShape } from './slide-model/make-slide-shape';
export { makeSlideTransition } from './slide-model/make-slide-transition';
export { newSlideId } from './slide-model/new-slide-id';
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
  slideBackgroundFillSchema,
  slideCaptionCueSchema,
  slideRecordStrokeSchema,
  slideShapeSchema,
  slideThemeSchema,
  slideTransitionSchema,
} from './slide-model/part-01';
export type {
  Slide,
  SlideDeck,
  SlideGuide,
  SlideLayoutDef,
  SlideMaster,
  SlideMasterTextStyle,
  SlidePlaceholder,
  SlidePlaceholderType,
  SlideRecordSettings,
  SlideReviewRevision,
  SlideReviewSettings,
  SlideShowSettings,
  SlideViewSettings,
} from './slide-model/part-02';
export {
  slideDeckSchema,
  slideHandoutMasterSchema,
  slideLayoutDefSchema,
  slideMasterSchema,
  slideMasterTextStyleSchema,
  slideNotesMasterSchema,
  slidePlaceholderSchema,
  slideRecordingSchema,
  slideRecordSettingsSchema,
  slideReviewSettingsSchema,
  slideSchema,
  slideShowSettingsSchema,
  slideViewSettingsSchema,
} from './slide-model/part-02';

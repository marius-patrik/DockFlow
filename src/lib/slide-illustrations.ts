/** Illustrations + Links (slice 12, §3.2/§3.3): icon library,
 * SmartArt gallery + layout geometry, chart gallery + data maths,
 * hyperlink/action/zoom resolution. Pure, shared by panel, server
 * procedures and smoke tests. No new dependencies. */

/** Split into declaration parts under ./slide-illustrations/ so no single file is a god-file. */
export {
  foldText,
  ICON_CATEGORIES,
  SLIDE_ICONS,
  searchIcons,
  slideIcon,
  iconSvgMarkup,
  iconSvgDataUrl,
  makeIconShape,
  SMARTART_LAYOUTS,
  smartArtLayout,
  smartArtNodes,
  SMARTART_PALETTE,
  makeSmartArtShape,
} from './slide-illustrations/part-01';
export type {
  IconCategory,
  SlideIcon,
  SmartArtCategory,
  SmartArtLayout,
  SmartArtNode,
  ChartTypeId,
  ChartTypeInfo,
} from './slide-illustrations/part-01';
export {
  CHART_TYPES,
  chartTypeInfo,
  makeGalleryChartShape,
  chartToGrid,
  gridToChart,
  histogramBins,
  waterfallSteps,
  quartiles,
  normaliseLink,
  resolveLink,
  actionVerdict,
  deckBookmarks,
  deckSections,
  makeZoomShape,
  illustrationsCatalogue,
} from './slide-illustrations/part-02';
export type {
  LinkKind,
  LinkVerdict,
  LinkResolution,
  ActionVerdict,
} from './slide-illustrations/part-02';

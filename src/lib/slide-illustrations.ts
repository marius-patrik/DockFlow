/** Illustrations + Links (slice 12, §3.2/§3.3): icon library,
 * SmartArt gallery + layout geometry, chart gallery + data maths,
 * hyperlink/action/zoom resolution. Pure, shared by panel, server
 * procedures and smoke tests. No new dependencies. */

export type {
  ChartTypeId,
  ChartTypeInfo,
  IconCategory,
  SlideIcon,
  SmartArtCategory,
  SmartArtLayout,
  SmartArtNode,
} from './slide-illustrations/part-01';
/** Split into declaration parts under ./slide-illustrations/ so no single file is a god-file. */
export {
  foldText,
  ICON_CATEGORIES,
  iconSvgDataUrl,
  iconSvgMarkup,
  makeIconShape,
  makeSmartArtShape,
  SLIDE_ICONS,
  SMARTART_LAYOUTS,
  SMARTART_PALETTE,
  searchIcons,
  slideIcon,
  smartArtLayout,
  smartArtNodes,
} from './slide-illustrations/part-01';
export type {
  ActionVerdict,
  LinkKind,
  LinkResolution,
  LinkVerdict,
} from './slide-illustrations/part-02';
export {
  actionVerdict,
  CHART_TYPES,
  chartToGrid,
  chartTypeInfo,
  deckBookmarks,
  deckSections,
  gridToChart,
  histogramBins,
  illustrationsCatalogue,
  makeGalleryChartShape,
  makeZoomShape,
  normaliseLink,
  quartiles,
  resolveLink,
  waterfallSteps,
} from './slide-illustrations/part-02';

/** Illustrations + Links (slice 12, §3.2/§3.3): icon library,
 * SmartArt gallery + layout geometry, chart gallery + data maths,
 * hyperlink/action/zoom resolution. Pure, shared by panel, server
 * procedures and smoke tests. No new dependencies. */

export { actionVerdict } from './slide-illustrations/action-verdict';
export { chartToGrid } from './slide-illustrations/chart-to-grid';
export { chartTypeInfo } from './slide-illustrations/chart-type-info';
export { deckBookmarks } from './slide-illustrations/deck-bookmarks';
export { deckSections } from './slide-illustrations/deck-sections';
export { gridToChart } from './slide-illustrations/grid-to-chart';
export { histogramBins } from './slide-illustrations/histogram-bins';
export { iconSvgDataUrl } from './slide-illustrations/icon-svg-data-url';
export { illustrationsCatalogue } from './slide-illustrations/illustrations-catalogue';
export { makeGalleryChartShape } from './slide-illustrations/make-gallery-chart-shape';
export { makeIconShape } from './slide-illustrations/make-icon-shape';
export { makeSmartArtShape } from './slide-illustrations/make-smart-art-shape';
export { makeZoomShape } from './slide-illustrations/make-zoom-shape';
export { normaliseLink } from './slide-illustrations/normalise-link';
export type { IconCategory } from './slide-illustrations/part-01';
/** Split into declaration parts under ./slide-illustrations/ so no single file is a god-file. */
export {
  ICON_CATEGORIES,
  SLIDE_ICONS,
  SMARTART_LAYOUTS,
  SMARTART_PALETTE,
} from './slide-illustrations/part-01';
export { CHART_TYPES } from './slide-illustrations/part-02';
export { quartiles } from './slide-illustrations/quartiles';
export { resolveLink } from './slide-illustrations/resolve-link';
export { searchIcons } from './slide-illustrations/search-icons';
export { slideIcon } from './slide-illustrations/slide-icon';
export { smartArtLayout } from './slide-illustrations/smart-art-layout';
export { smartArtNodes } from './slide-illustrations/smart-art-nodes';
export { waterfallSteps } from './slide-illustrations/waterfall-steps';

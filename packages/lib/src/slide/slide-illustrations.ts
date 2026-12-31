/** Illustrations + Links (slice 12, §3.2/§3.3): icon library,
 * SmartArt gallery + layout geometry, chart gallery + data maths,
 * hyperlink/action/zoom resolution. Pure, shared by panel, server
 * procedures and smoke tests. No new dependencies. */

export { actionVerdict } from '@dockflow/lib/slide/slide-illustrations/action-verdict';
export { chartToGrid } from '@dockflow/lib/slide/slide-illustrations/chart-to-grid';
export { chartTypeInfo } from '@dockflow/lib/slide/slide-illustrations/chart-type-info';
export { deckBookmarks } from '@dockflow/lib/slide/slide-illustrations/deck-bookmarks';
export { deckSections } from '@dockflow/lib/slide/slide-illustrations/deck-sections';
export { gridToChart } from '@dockflow/lib/slide/slide-illustrations/grid-to-chart';
export { histogramBins } from '@dockflow/lib/slide/slide-illustrations/histogram-bins';
export { iconSvgDataUrl } from '@dockflow/lib/slide/slide-illustrations/icon-svg-data-url';
export { illustrationsCatalogue } from '@dockflow/lib/slide/slide-illustrations/illustrations-catalogue';
export { makeGalleryChartShape } from '@dockflow/lib/slide/slide-illustrations/make-gallery-chart-shape';
export { makeIconShape } from '@dockflow/lib/slide/slide-illustrations/make-icon-shape';
export { makeSmartArtShape } from '@dockflow/lib/slide/slide-illustrations/make-smart-art-shape';
export { makeZoomShape } from '@dockflow/lib/slide/slide-illustrations/make-zoom-shape';
export { normaliseLink } from '@dockflow/lib/slide/slide-illustrations/normalise-link';
export type { IconCategory } from '@dockflow/lib/slide/slide-illustrations/part-01';
/** Split into declaration parts under ./slide-illustrations/ so no single file is a god-file. */
export {
  ICON_CATEGORIES,
  SLIDE_ICONS,
  SMARTART_LAYOUTS,
  SMARTART_PALETTE,
} from '@dockflow/lib/slide/slide-illustrations/part-01';
export { CHART_TYPES } from '@dockflow/lib/slide/slide-illustrations/part-02';
export { quartiles } from '@dockflow/lib/slide/slide-illustrations/quartiles';
export { resolveLink } from '@dockflow/lib/slide/slide-illustrations/resolve-link';
export { searchIcons } from '@dockflow/lib/slide/slide-illustrations/search-icons';
export { slideIcon } from '@dockflow/lib/slide/slide-illustrations/slide-icon';
export { smartArtLayout } from '@dockflow/lib/slide/slide-illustrations/smart-art-layout';
export { smartArtNodes } from '@dockflow/lib/slide/slide-illustrations/smart-art-nodes';
export { waterfallSteps } from '@dockflow/lib/slide/slide-illustrations/waterfall-steps';

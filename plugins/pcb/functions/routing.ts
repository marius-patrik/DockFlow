/**
 * Interactive routing + track editing (slice 23, .agents/notes/requirements/kicad.md §5):
 * corner modes (45°/90°/free), collision highlight, walk-around detours,
 * push-and-shove of tracks, via types with stackup span rules, width
 * switching, layer switching with automatic via, differential pairs,
 * length/skew tuning meanders, live length/delay, chain selection and
 * editing, segment/corner/via dragging, break/merge/heal, unroute scopes,
 * board cleanup, BGA/QFN fanout, arc tracks, teardrops, via stitching and
 * shielding. Slice 42 adds predefined-size choices, via shove, route
 * snap/optimize, mid-route vias, net highlight view and diff-pair skew
 * tuning. Pure functions over the board model; the panel and the
 * `kicad.routing.*` server procedures (auto-MCP) share this engine.
 */

export { arcTrack } from './routing/arc-track';
export { breakTrack } from './routing/break-track';
export { cleanupBoard } from './routing/cleanup-board';
export { cleanupReport } from './routing/cleanup-report';
export { delayPs } from './routing/delay-ps';
export { diffPairSkewReport } from './routing/diff-pair-skew-report';
export { dragCorner } from './routing/drag-corner';
export { dragTrackSegment } from './routing/drag-track-segment';
export { dragVia } from './routing/drag-via';
export { editTracks } from './routing/edit-tracks';
export { fanoutFootprint } from './routing/fanout-footprint';
export { healTracks } from './routing/heal-tracks';
export { meanderPath } from './routing/meander-path';
/** Split into declaration parts under ./routing/ so no single file is a god-file. */
export { midRouteVia } from './routing/mid-route-via';
export { netHighlightView } from './routing/net-highlight-view';
export { netLengthReadout } from './routing/net-length-readout';
export { nextViaType } from './routing/next-via-type';
export { normalizeRoutingOptions } from './routing/normalize-routing-options';
export { optimizeRoutePoints } from './routing/optimize-route-points';
export {
  deleteRoutingItems,
  dragCornerDetailed,
  dragTrackSegmentDetailed,
  dragViaDetailed,
  trackAtPoint,
  viaAtPoint,
} from './routing/part-02';
export { pathLength } from './routing/path-length';
export { placeVia } from './routing/place-via';
export { predefinedSizeChoices } from './routing/predefined-size-choices';
export { routeDiffPair } from './routing/route-diff-pair';
export { routePath } from './routing/route-path';
export { routeWithLayerSwitch } from './routing/route-with-layer-switch';
export { routingCollisions } from './routing/routing-collisions';
export type {
  CornerMode,
  RouterMode,
  ViaSize,
  ViaType,
} from './routing/routing-types';
export { shoveTracks } from './routing/shove-tracks';
export { snapRoutePoint } from './routing/snap-route-point';
export { swapDiffPairPolarity } from './routing/swap-diff-pair-polarity';
export { teardropPolygon } from './routing/teardrop-polygon';
export { trackChain } from './routing/track-chain';
export { tracksFromPath } from './routing/tracks-from-path';
export { tuneDiffPairSkew } from './routing/tune-diff-pair-skew';
export { tuneNetLength } from './routing/tune-net-length';
export { unroute } from './routing/unroute';
export { viaShielding } from './routing/via-shielding';
export { viaSpan } from './routing/via-span';
export { viaStitching } from './routing/via-stitching';
export { walkAroundPath } from './routing/walk-around-path';
export { widthChoices } from './routing/width-choices';

/**
 * Interactive routing + track editing (slice 23, .agents/requirements/kicad.md §5):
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

export type {
  CornerMode,
  RouterMode,
  ViaSize,
  ViaType,
} from '@dockflow/plugin-pcb/functions/routing/part-01';
/** Split into declaration parts under ./routing/ so no single file is a god-file. */
export {
  midRouteVia,
  nextViaType,
  normalizeRoutingOptions,
  optimizeRoutePoints,
  pathLength,
  placeVia,
  predefinedSizeChoices,
  routePath,
  routingCollisions,
  shoveTracks,
  snapRoutePoint,
  tracksFromPath,
  viaSpan,
  walkAroundPath,
  widthChoices,
} from '@dockflow/plugin-pcb/functions/routing/part-01';

export type {
  RoutingDragOptions,
  RoutingDragResult,
} from '@dockflow/plugin-pcb/functions/routing/part-02';
export {
  breakTrack,
  delayPs,
  deleteRoutingItems,
  diffPairSkewReport,
  dragCorner,
  dragCornerDetailed,
  dragTrackSegment,
  dragTrackSegmentDetailed,
  dragVia,
  dragViaDetailed,
  editTracks,
  healTracks,
  meanderPath,
  netHighlightView,
  netLengthReadout,
  routeDiffPair,
  routeWithLayerSwitch,
  swapDiffPairPolarity,
  trackAtPoint,
  trackChain,
  tuneDiffPairSkew,
  tuneNetLength,
  unroute,
  viaAtPoint,
} from '@dockflow/plugin-pcb/functions/routing/part-02';
export {
  arcTrack,
  cleanupBoard,
  cleanupReport,
  fanoutFootprint,
  teardropPolygon,
  viaShielding,
  viaStitching,
} from '@dockflow/plugin-pcb/functions/routing/part-03';

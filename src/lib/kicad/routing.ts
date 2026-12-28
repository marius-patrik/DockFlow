/**
 * Interactive routing + track editing (slice 23, docs/parity/kicad.md §5):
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
  Point,
  RouterMode,
  RoutingCollision,
  RoutingOptions,
  ViaSize,
  ViaType,
} from './routing/part-01';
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
  VIA_TYPE_CYCLE,
  viaSpan,
  walkAroundPath,
  widthChoices,
} from './routing/part-01';
export type {
  CleanupReport,
  DiffPairRoute,
  NetLengthReadout,
  TuningSettings,
  UnrouteScope,
} from './routing/part-02';
export {
  breakTrack,
  delayPs,
  diffPairSkewReport,
  dragCorner,
  dragTrackSegment,
  dragVia,
  editTracks,
  healTracks,
  meanderPath,
  netHighlightView,
  netLengthReadout,
  offsetPath,
  routeDiffPair,
  routeWithLayerSwitch,
  swapDiffPairPolarity,
  trackChain,
  tuneDiffPairSkew,
  tuneNetLength,
  unroute,
} from './routing/part-02';
export {
  arcTrack,
  cleanupBoard,
  cleanupReport,
  fanoutFootprint,
  teardropPolygon,
  viaShielding,
  viaStitching,
} from './routing/part-03';

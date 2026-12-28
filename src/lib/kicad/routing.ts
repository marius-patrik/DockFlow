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

/** Split into declaration parts under ./routing/ so no single file is a god-file. */
export {
  normalizeRoutingOptions,
  pathLength,
  routePath,
  tracksFromPath,
  routingCollisions,
  walkAroundPath,
  shoveTracks,
  VIA_TYPE_CYCLE,
  nextViaType,
  viaSpan,
  placeVia,
  widthChoices,
  predefinedSizeChoices,
  optimizeRoutePoints,
  snapRoutePoint,
  midRouteVia,
} from './routing/part-01';
export type {
  Point,
  CornerMode,
  RouterMode,
  ViaType,
  RoutingOptions,
  RoutingCollision,
  ViaSize,
} from './routing/part-01';
export {
  routeWithLayerSwitch,
  offsetPath,
  routeDiffPair,
  swapDiffPairPolarity,
  delayPs,
  netLengthReadout,
  meanderPath,
  tuneNetLength,
  diffPairSkewReport,
  netHighlightView,
  tuneDiffPairSkew,
  trackChain,
  editTracks,
  dragTrackSegment,
  dragCorner,
  dragVia,
  breakTrack,
  healTracks,
  unroute,
} from './routing/part-02';
export type {
  DiffPairRoute,
  NetLengthReadout,
  TuningSettings,
  UnrouteScope,
  CleanupReport,
} from './routing/part-02';
export {
  cleanupReport,
  cleanupBoard,
  fanoutFootprint,
  arcTrack,
  teardropPolygon,
  viaStitching,
  viaShielding,
} from './routing/part-03';

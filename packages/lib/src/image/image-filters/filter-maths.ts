/**
 * Image slice 38 (§53): pure filter maths over RGBA buffers.
 * Server-side processing of record; client only renders results.
 * Alpha is preserved by every filter except Offset transparent mode.
 */

export type { RgbaImage } from '@dockflow/lib/image/image-filters/filter-maths/part-01';
/** Split into declaration parts under ./filter-maths/ so no single file is a god-file. */
export {
  addNoise,
  averageFilter,
  blurFilter,
  blurMoreFilter,
  boxBlur,
  cloudsFilter,
  colourHalftone,
  convolve,
  crystallizeFilter,
  diffuseFilter,
  dustScratches,
  embossFilter,
  fibersFilter,
  findEdges,
  gaussianBlur,
  gaussianKernel,
  lensFlare,
  makeImage,
  medianFilter,
  mosaicFilter,
  motionBlur,
  pinchFilter,
  pointillizeFilter,
  polarCoordinates,
  radialBlur,
  rippleFilter,
  sharpenEdges,
  sharpenFilter,
  sharpenMoreFilter,
  shearFilter,
  solarizeFilter,
  spherizeFilter,
  surfaceBlur,
  tilesFilter,
  traceContour,
  twirlFilter,
  unsharpMask,
  waveFilter,
  windFilter,
  zigzagFilter,
} from '@dockflow/lib/image/image-filters/filter-maths/part-01';

export {
  cutoutFilter,
  diffStats,
  filmGrainFilter,
  filterAvailability,
  highPass,
  hsbSplit,
  maximumFilter,
  minimumFilter,
  mixFiltered,
  offsetFilter,
  repeatLastFilter,
  smartFilterStackOps,
} from '@dockflow/lib/image/image-filters/filter-maths/part-02';

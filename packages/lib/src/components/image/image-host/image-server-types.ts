/** Server-owned image document/engine types the host contract
 * returns, projected from the server declaration (issue #319);
 * the client registration assignability check keeps this
 * structural copy honest against the server originals. */
export interface ImageDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  updatedAt: string;
  resolution?: number | undefined;
  selection?: ImageSelection | null | undefined;
  comps?:
    | {
        id: string;
        name: string;
        state: Record<
          string,
          {
            visible: boolean;
            opacity: number;
          }
        >;
      }[]
    | undefined;
  /** Colour + print state (slice 5). Absent = RGB / 8-bit / sRGB. */
  colorMode?: ColorMode | undefined;
  bitDepth?: BitDepth | undefined;
  profile?: WorkingProfile | undefined;
  /** Embedded ICC profile name preserved on open (PLAN 27); the
   * declared `profile` is the recognised space it names, when any. */
  embeddedProfileName?: string | undefined;
  proof?: ProofSetup | null | undefined;
  indexedPalette?:
    | {
        r: number;
        g: number;
        b: number;
      }[]
    | undefined;
  duotoneInks?: DuotoneInk[] | undefined;
  /** Saved work paths (slice 6). */
  paths?: WorkPath[] | undefined;
  /** Camera Raw presets + snapshots (slice 7). */
  rawPresets?: RawPreset[] | undefined;
  rawSnapshots?:
    | {
        id: string;
        name: string;
        settings: RawSettings;
        masks: RawMask[];
      }[]
    | undefined;
  /** AI provenance chain + prompt history (slice 8). */
  provenance?: ProvenanceRecord[] | undefined;
  aiPromptHistory?: string[] | undefined;
  /** Analysis + measurement state (slice 9). */
  measurementScale?:
    | import('@dockflow/lib/image/image-analysis').MeasurementScale
    | null
    | undefined;
  colorSamplers?: import('@dockflow/lib/image/image-analysis').ColorSampler[] | undefined;
  countGroups?: import('@dockflow/lib/image/image-analysis').CountGroup[] | undefined;
  measurements?: import('@dockflow/lib/image/image-analysis').MeasurementEntry[] | undefined;
  /** History options + snapshots + edit log (slice 9). */
  historyOptions?: import('@dockflow/lib/image/image-analysis').HistoryOptions | undefined;
  snapshots?: ImageSnapshot[] | undefined;
  editLog?:
    | {
        at: string;
        action: string;
      }[]
    | undefined;
  /** Frame/video timeline + variables/data sets (slice 10). */
  timeline?: import('@dockflow/lib/image/image-timeline').ImageTimeline | undefined;
  variables?: import('@dockflow/lib/image/image-timeline').ImageVariable[] | undefined;
  dataSets?: import('@dockflow/lib/image/image-timeline').DataSet[] | undefined;
  /** Actions/batch/scripts/plugins state (slice 11). */
  automation?: import('@dockflow/lib/image/image-automation').AutomationState | undefined;
  /** Screen-reader description (slice 14, §25). */
  altText?: string | null | undefined;
  /** Scripting object model state (slice 22, §37). */
  guides?:
    | {
        id: string;
        orientation: 'horizontal' | 'vertical';
        position: number;
      }[]
    | undefined;
  artboards?:
    | {
        id: string;
        name: string;
        x: number;
        y: number;
        width: number;
        height: number;
      }[]
    | undefined;
  /** Saved alpha channels (raw per-pixel alpha, base64). */
  channels?:
    | {
        id: string;
        name: string;
        width: number;
        height: number;
        alphaBase64: string;
      }[]
    | undefined;
  metadata?:
    | {
        title?: string | undefined;
        author?: string | undefined;
        copyright?: string | undefined;
        description?: string | undefined;
        keywords?: string[] | undefined;
      }
    | undefined;
}

export interface ImageSelection {
  kind: 'rect' | 'ellipse' | 'polygon' | 'mask';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Raw per-pixel alpha (width*height bytes, base64) for AI mask selections (slice 8). */
  maskAlphaBase64?: string | undefined;
  points?:
    | {
        x: number;
        y: number;
      }[]
    | undefined;
  inverted?: boolean | undefined;
  feather?: number | undefined;
}

export type ColorMode =
  'rgb' | 'grayscale' | 'cmyk' | 'lab' | 'indexed' | 'duotone' | 'bitmap' | 'multichannel';

export type BitDepth = 8 | 16 | 32;

export type WorkingProfile = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';

export interface ProofSetup {
  simulate: 'cmyk' | WorkingProfile;
  intent: RenderingIntent;
  simulatePaper: boolean;
  simulateBlackInk: boolean;
  gamutWarning: boolean;
}

export interface DuotoneInk {
  color: {
    r: number;
    g: number;
    b: number;
  };
  /** Curve exponent: >1 holds the ink back in highlights. */
  gamma?: number | undefined;
}

export interface WorkPath {
  id: string;
  name: string;
  points: PathPoint[];
  closed: boolean;
}

export interface RawPreset {
  id: string;
  name: string;
  settings: RawSettings;
  builtin?: boolean | undefined;
}

export interface RawSettings {
  profile?: RawProfile | undefined;
  profileAmount?: number | undefined;
  whiteBalance?: WhiteBalancePreset | undefined;
  temperature?: number | undefined;
  tint?: number | undefined;
  exposure?: number | undefined;
  contrast?: number | undefined;
  highlights?: number | undefined;
  shadows?: number | undefined;
  whites?: number | undefined;
  blacks?: number | undefined;
  texture?: number | undefined;
  clarity?: number | undefined;
  dehaze?: number | undefined;
  vibrance?: number | undefined;
  saturation?: number | undefined;
  /** Parametric curve regions + point curves (0..255 coordinates). */
  curveShadows?: number | undefined;
  curveDarks?: number | undefined;
  curveLights?: number | undefined;
  curveHighlights?: number | undefined;
  curvePoints?: CurvePoint[] | undefined;
  curveRed?: CurvePoint[] | undefined;
  curveGreen?: CurvePoint[] | undefined;
  curveBlue?: CurvePoint[] | undefined;
  /** Colour mixer: 8 ranges, each hue/saturation/luminance -100..100. */
  colorMixer?:
    | Partial<
        Record<
          'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta',
          {
            hue?: number | undefined;
            saturation?: number | undefined;
            luminance?: number | undefined;
          }
        >
      >
    | undefined;
  grading?:
    | {
        shadows?: GradeWheel | undefined;
        midtones?: GradeWheel | undefined;
        highlights?: GradeWheel | undefined;
        global?: GradeWheel | undefined;
        blending?: number | undefined;
        balance?: number | undefined;
      }
    | undefined;
  detail?:
    | {
        sharpenAmount?: number | undefined;
        sharpenRadius?: number | undefined;
        sharpenDetail?: number | undefined;
        sharpenMasking?: number | undefined;
        noiseLuminance?: number | undefined;
        noiseColor?: number | undefined;
        noiseDetail?: number | undefined;
        noiseContrast?: number | undefined;
        noiseSmoothness?: number | undefined;
        aiDenoise?: number | undefined;
        rawEnhance?: boolean | undefined;
      }
    | undefined;
  optics?:
    | {
        chromaticAberration?: boolean | undefined;
        caRedCyan?: number | undefined;
        caBlueYellow?: number | undefined;
        defringePurpleAmount?: number | undefined;
        defringePurpleHue?: [number, number] | undefined;
        defringeGreenAmount?: number | undefined;
        defringeGreenHue?: [number, number] | undefined;
        lensDistortion?: number | undefined;
        vignetteCorrection?: number | undefined;
        enableLensProfile?: boolean | undefined;
        lensProfile?: string | undefined;
      }
    | undefined;
  geometry?:
    | {
        upright?: 'off' | 'auto' | 'level' | 'vertical' | 'full' | 'guided' | undefined;
        distortion?: number | undefined;
        vertical?: number | undefined;
        horizontal?: number | undefined;
        rotate?: number | undefined;
        scale?: number | undefined;
        aspect?: number | undefined;
        xOffset?: number | undefined;
        yOffset?: number | undefined;
        constrainCrop?: boolean | undefined;
        guidedLines?:
          | {
              x0: number;
              y0: number;
              x1: number;
              y1: number;
            }[]
          | undefined;
      }
    | undefined;
  effects?:
    | {
        grainAmount?: number | undefined;
        grainSize?: number | undefined;
        grainRoughness?: number | undefined;
        vignetteAmount?: number | undefined;
        vignetteMidpoint?: number | undefined;
        vignetteRoundness?: number | undefined;
        vignetteFeather?: number | undefined;
        vignetteHighlights?: number | undefined;
      }
    | undefined;
  calibration?:
    | {
        processVersion?: number | undefined;
        shadowTint?: number | undefined;
        redPrimaryHue?: number | undefined;
        redPrimarySaturation?: number | undefined;
        greenPrimaryHue?: number | undefined;
        greenPrimarySaturation?: number | undefined;
        bluePrimaryHue?: number | undefined;
        bluePrimarySaturation?: number | undefined;
      }
    | undefined;
  /** Point colour: sampled hue centre + range, hue/sat/lum shifts. */
  pointColor?:
    | {
        hue?: number | undefined;
        range?: number | undefined;
        hueShift?: number | undefined;
        saturationShift?: number | undefined;
        luminanceShift?: number | undefined;
      }
    | undefined;
  /** Heal panel spots (pixel coords in source space). */
  healSpots?:
    | {
        x: number;
        y: number;
        radius: number;
        mode?: 'remove' | 'heal' | 'clone' | undefined;
        opacity?: number | undefined;
        sourceX?: number | undefined;
        sourceY?: number | undefined;
      }[]
    | undefined;
  redEyeSpots?:
    | {
        x: number;
        y: number;
        radius: number;
      }[]
    | undefined;
  /** Crop panel: fractional rect of the source + straighten/flip. */
  crop?:
    | {
        x?: number | undefined;
        y?: number | undefined;
        width?: number | undefined;
        height?: number | undefined;
        straighten?: number | undefined;
        flipHorizontal?: boolean | undefined;
        flipVertical?: boolean | undefined;
      }
    | undefined;
  seed?: number | undefined;
}

export interface RawMask {
  id?: string | undefined;
  name?: string | undefined;
  kind:
    | 'linear'
    | 'radial'
    | 'brush'
    | 'color-range'
    | 'luminance-range'
    | 'subject'
    | 'sky'
    | 'background'
    | 'people'
    | 'objects'
    | 'depth-range';
  mode?: 'add' | 'subtract' | 'intersect' | undefined;
  invert?: boolean | undefined;
  feather?: number | undefined;
  /** linear: gradient from (x0,y0) to (x1,y1); radial: centre + radii. */
  x0?: number | undefined;
  y0?: number | undefined;
  x1?: number | undefined;
  y1?: number | undefined;
  radiusX?: number | undefined;
  radiusY?: number | undefined;
  rotation?: number | undefined;
  strokes?:
    | {
        points: {
          x: number;
          y: number;
        }[];
        radius: number;
        flow?: number | undefined;
      }[]
    | undefined;
  color?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  range?: number | undefined;
  luminance?: number | undefined;
  settings: RawSettings;
}

export interface ProvenanceRecord {
  id: string;
  at: string;
  operation: string;
  modelId: string;
  modelVersion: string;
  prompt?: string | undefined;
  seed?: number | undefined;
  generated: boolean;
  hash: string;
}

export interface ImageSnapshot {
  id: string;
  name: string;
  kind: 'full' | 'merged' | 'layer';
  createdAt: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  selection?: ImageSelection | null | undefined;
}

export type Rgb = {
  r: number;
  g: number;
  b: number;
};

export interface AiModelInfo {
  id: string;
  version: string;
  kind: 'segmentation' | 'neural-filter' | 'generative' | 'upscale';
  status: 'ready';
  group: 'featured' | 'beta';
  description: string;
}

export type NeuralFilterId =
  | 'skin-smoothing'
  | 'jpeg-artifacts'
  | 'photo-restoration'
  | 'colorize'
  | 'depth-blur'
  | 'harmonization'
  | 'landscape-mixer'
  | 'style-transfer'
  | 'makeup-transfer'
  | 'smart-portrait'
  | 'depth-haze'
  | 'colour-transfer'
  | 'denoise'
  | 'enhance-detail';

export interface ImageAiProviderStatus {
  provider: 'local' | 'openai-compatible';
  configured: boolean;
  model: string | null;
  baseUrl: string | null;
  detail: string;
}

export interface BatchResult {
  files: BatchFile[];
  errors: {
    source: string;
    message: string;
  }[];
  errorLog: string;
}

export interface EmbeddedProfileReport {
  name: string | null;
  recognisedSpaceId: import('@dockflow/lib/image/image-colour').WorkingSpaceId | null;
  /** Authored profile id (RGB/CMYK/gray) when recognised. */
  recognisedProfileId: import('@dockflow/lib/image/image-colour').AuthoredProfileId | null;
  profileBytes: number;
  action: import('@dockflow/lib/image/image-colour').ProfileOnOpenAction;
  mismatch: boolean;
  /** No embedded profile was present (missing-profile warning path). */
  missing: boolean;
  /** Policy asks for a dialog; `action` is the safe default applied. */
  needsDialog: boolean;
  note: string;
}

export interface RawPanelProbe {
  settings: RawSettings;
  masks: RawMask[];
}

export interface FilterVerification {
  id: string;
  label: string;
  group: string;
  pass: boolean;
  changedShare: number;
  deterministic: boolean;
  smartAttenuates: boolean;
  maskRespected: boolean;
  alphaPreserved: boolean;
  evidence: string;
}

export interface ImportProbeResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export interface RawPanelResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export interface ScriptApiProbeResult {
  id: string;
  label: string;
  pass: boolean;
  evidence: string;
}

export type PreviewAdjustment =
  | 'levels'
  | 'curves'
  | 'hue-saturation'
  | 'vibrance'
  | 'black-white'
  | 'colour-balance'
  | 'invert'
  | 'posterize';

export interface ProfileFileResult {
  format: string;
  profileName: string | null;
  recognisedSpaceId: import('@dockflow/lib/image/image-colour').WorkingSpaceId | null;
  recognisedProfileId: import('@dockflow/lib/image/image-colour').AuthoredProfileId | null;
  bytes: number;
  dataBase64: string;
}

export type ProfileExportFormat = 'jpeg' | 'png' | 'psd' | 'psb' | 'tiff' | 'webp' | 'avif' | 'jxl';

export type BlendMode =
  | 'normal'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'behind'
  | 'clear';

export type WarpStyle =
  'none' | 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'fish' | 'rise' | 'squeeze' | 'twist';

export type ShapeKind =
  'rect' | 'rounded-rect' | 'ellipse' | 'polygon' | 'star' | 'line' | 'custom-path';

export interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface Probe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export interface EdgeProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageInteractiveProbe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export interface ImageLayersProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageMetadataProbe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export interface ImagePaintingVerifyProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageRetouchVerifyProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageTransformProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageTypeshapeVerifyProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ExportBatchResult {
  files: ExportFileResult[];
  errors: {
    path: string;
    error: string;
  }[];
  folder: string;
}

export type PreviewFilter =
  | 'gaussian-blur'
  | 'motion-blur'
  | 'sharpen'
  | 'emboss'
  | 'find-edges'
  | 'mosaic'
  | 'add-noise'
  | 'clouds'
  | 'solarize'
  | 'twirl';

export interface GeneratorDocumentState {
  enabled: boolean;
  folder?: string | undefined;
  lastRunAt?: string | undefined;
  lastAssets: string[];
}

export interface ExportFileResult {
  path: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
}

export type PreviewRetouchTool = 'spot-heal' | 'clone' | 'dodge' | 'burn' | 'sponge' | 'dust';

export interface ImageFiltersVerifyProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface ImageHistoryVerifyProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}

export interface MatrixResult {
  id: string;
  label: string;
  pass: boolean;
  status: 'verified' | 'status';
  evidence: string;
}

export interface ImageLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  pngBase64: string;
  /** Linear float master (32-bit TIFF, base64, canvas-sized) for
   * 16/32-bit layers: values outside 0..1 live here at 32-bit depth,
   * full uint16 precision at 16-bit; pngBase64 is the clamped 8-bit
   * preview cache. Pixel tools edit the master and regenerate the
   * preview. Document bitDepth is the deepest master depth. */
  floatTiffBase64?: string | undefined;
  /** Depth the float master carries; absent = 32 (HDR float). */
  floatMasterBitDepth?: MasterBitDepth | undefined;
  /** Generative layer state (slice 8): prompt, seed, variations. */
  generative?: GenerativeParams | undefined;
  maskPngBase64?: string | null | undefined;
  maskEnabled?: boolean | undefined;
  kind?:
    | 'raster'
    | 'adjustment'
    | 'fill'
    | 'smart'
    | 'text'
    | 'shape'
    | 'frame'
    | 'generative'
    | undefined;
  /** Type/shape/frame parameters (slice 6); pngBase64 is the rendered cache. */
  text?: TextParams | undefined;
  shape?: ShapeParams | undefined;
  frame?: FrameParams | undefined;
  adjustment?:
    | {
        type: AdjustmentType;
        params: AdjustmentParams;
      }
    | undefined;
  fill?:
    | {
        type: 'solid' | 'gradient';
        color: RgbLike;
        colorB?: RgbLike | undefined;
        angle?: number | undefined;
        style?: 'linear' | 'radial' | undefined;
        reverse?: boolean | undefined;
      }
    | undefined;
  clipped?: boolean | undefined;
  fillOpacity?: number | undefined;
  styles?: LayerStyle | undefined;
  smartSourcePngBase64?: string | undefined;
  /** Placed smart-object provenance (slice 23, §38): embedded/linked
   * source, its untransformed size, and the transform-on-place rect. */
  placed?:
    | {
        linked: boolean;
        sourceName: string;
        sourceRef?: string | undefined;
        sourceHash?: string | undefined;
        sourceWidth: number;
        sourceHeight: number;
        rect: {
          x: number;
          y: number;
          width: number;
          height: number;
          rotation: number;
        };
        rasterise?: string | undefined;
        profileAssumption?: string | undefined;
      }
    | undefined;
  /** Non-destructive filter stack (slice 4), applied in order at composite. */
  smartFilters?: SmartFilter[] | undefined;
  /** Camera Raw develop state (slice 7): untouched source + settings. */
  /** Placed stock asset (slice 13); watermarked pixels until licensed. */
  stock?:
    | {
        assetId: string;
        licensed: boolean;
      }
    | undefined;
  /** Screen-reader description (slice 14, §25). */
  altText?: string | null | undefined;
  rawSourcePngBase64?: string | undefined;
  /**
   * Complete-in-ACR HDR layer: Camera Raw develop re-renders from
   * the float radiance master (`floatTiffBase64`) instead of the
   * 8-bit source PNG, so HDR headroom survives every re-edit.
   */
  rawFloatSource?: boolean | undefined;
  rawSettings?: RawSettings | undefined;
  rawMasks?: RawMask[] | undefined;
  groupId?: string | null | undefined;
  groupName?: string | undefined;
  locked?: boolean | undefined;
  colorLabel?: string | null | undefined;
}

export type RenderingIntent = 'perceptual' | 'relative' | 'saturation' | 'absolute';

export type ImageColorPart01WorkingProfile = 'srgb' | 'adobe-rgb' | 'prophoto' | 'display-p3';

export interface PathPoint {
  x: number;
  y: number;
  /** Bezier handles (absolute); absent = straight segment. */
  inX?: number | undefined;
  inY?: number | undefined;
  outX?: number | undefined;
  outY?: number | undefined;
}

export interface ImageRawPart01RawSettings {
  profile?: RawProfile | undefined;
  profileAmount?: number | undefined;
  whiteBalance?: WhiteBalancePreset | undefined;
  temperature?: number | undefined;
  tint?: number | undefined;
  exposure?: number | undefined;
  contrast?: number | undefined;
  highlights?: number | undefined;
  shadows?: number | undefined;
  whites?: number | undefined;
  blacks?: number | undefined;
  texture?: number | undefined;
  clarity?: number | undefined;
  dehaze?: number | undefined;
  vibrance?: number | undefined;
  saturation?: number | undefined;
  /** Parametric curve regions + point curves (0..255 coordinates). */
  curveShadows?: number | undefined;
  curveDarks?: number | undefined;
  curveLights?: number | undefined;
  curveHighlights?: number | undefined;
  curvePoints?: CurvePoint[] | undefined;
  curveRed?: CurvePoint[] | undefined;
  curveGreen?: CurvePoint[] | undefined;
  curveBlue?: CurvePoint[] | undefined;
  /** Colour mixer: 8 ranges, each hue/saturation/luminance -100..100. */
  colorMixer?:
    | Partial<
        Record<
          'red' | 'orange' | 'yellow' | 'green' | 'aqua' | 'blue' | 'purple' | 'magenta',
          {
            hue?: number | undefined;
            saturation?: number | undefined;
            luminance?: number | undefined;
          }
        >
      >
    | undefined;
  grading?:
    | {
        shadows?: GradeWheel | undefined;
        midtones?: GradeWheel | undefined;
        highlights?: GradeWheel | undefined;
        global?: GradeWheel | undefined;
        blending?: number | undefined;
        balance?: number | undefined;
      }
    | undefined;
  detail?:
    | {
        sharpenAmount?: number | undefined;
        sharpenRadius?: number | undefined;
        sharpenDetail?: number | undefined;
        sharpenMasking?: number | undefined;
        noiseLuminance?: number | undefined;
        noiseColor?: number | undefined;
        noiseDetail?: number | undefined;
        noiseContrast?: number | undefined;
        noiseSmoothness?: number | undefined;
        aiDenoise?: number | undefined;
        rawEnhance?: boolean | undefined;
      }
    | undefined;
  optics?:
    | {
        chromaticAberration?: boolean | undefined;
        caRedCyan?: number | undefined;
        caBlueYellow?: number | undefined;
        defringePurpleAmount?: number | undefined;
        defringePurpleHue?: [number, number] | undefined;
        defringeGreenAmount?: number | undefined;
        defringeGreenHue?: [number, number] | undefined;
        lensDistortion?: number | undefined;
        vignetteCorrection?: number | undefined;
        enableLensProfile?: boolean | undefined;
        lensProfile?: string | undefined;
      }
    | undefined;
  geometry?:
    | {
        upright?: 'off' | 'auto' | 'level' | 'vertical' | 'full' | 'guided' | undefined;
        distortion?: number | undefined;
        vertical?: number | undefined;
        horizontal?: number | undefined;
        rotate?: number | undefined;
        scale?: number | undefined;
        aspect?: number | undefined;
        xOffset?: number | undefined;
        yOffset?: number | undefined;
        constrainCrop?: boolean | undefined;
        guidedLines?:
          | {
              x0: number;
              y0: number;
              x1: number;
              y1: number;
            }[]
          | undefined;
      }
    | undefined;
  effects?:
    | {
        grainAmount?: number | undefined;
        grainSize?: number | undefined;
        grainRoughness?: number | undefined;
        vignetteAmount?: number | undefined;
        vignetteMidpoint?: number | undefined;
        vignetteRoundness?: number | undefined;
        vignetteFeather?: number | undefined;
        vignetteHighlights?: number | undefined;
      }
    | undefined;
  calibration?:
    | {
        processVersion?: number | undefined;
        shadowTint?: number | undefined;
        redPrimaryHue?: number | undefined;
        redPrimarySaturation?: number | undefined;
        greenPrimaryHue?: number | undefined;
        greenPrimarySaturation?: number | undefined;
        bluePrimaryHue?: number | undefined;
        bluePrimarySaturation?: number | undefined;
      }
    | undefined;
  /** Point colour: sampled hue centre + range, hue/sat/lum shifts. */
  pointColor?:
    | {
        hue?: number | undefined;
        range?: number | undefined;
        hueShift?: number | undefined;
        saturationShift?: number | undefined;
        luminanceShift?: number | undefined;
      }
    | undefined;
  /** Heal panel spots (pixel coords in source space). */
  healSpots?:
    | {
        x: number;
        y: number;
        radius: number;
        mode?: 'remove' | 'heal' | 'clone' | undefined;
        opacity?: number | undefined;
        sourceX?: number | undefined;
        sourceY?: number | undefined;
      }[]
    | undefined;
  redEyeSpots?:
    | {
        x: number;
        y: number;
        radius: number;
      }[]
    | undefined;
  /** Crop panel: fractional rect of the source + straighten/flip. */
  crop?:
    | {
        x?: number | undefined;
        y?: number | undefined;
        width?: number | undefined;
        height?: number | undefined;
        straighten?: number | undefined;
        flipHorizontal?: boolean | undefined;
        flipVertical?: boolean | undefined;
      }
    | undefined;
  seed?: number | undefined;
}

export interface CurvePoint {
  x: number;
  y: number;
}

export interface GradeWheel {
  hue?: number | undefined;
  saturation?: number | undefined;
  luminance?: number | undefined;
}

export type RawProfile = 'color' | 'monochrome' | 'landscape' | 'portrait' | 'vivid' | 'flat';

export type WhiteBalancePreset =
  | 'as-shot'
  | 'auto'
  | 'daylight'
  | 'cloudy'
  | 'shade'
  | 'tungsten'
  | 'fluorescent'
  | 'flash'
  | 'custom';

export interface BatchFile {
  name: string;
  dataBase64: string;
  bytes: number;
  format: string;
  width: number;
  height: number;
}

export interface GenerativeParams {
  prompt: string;
  seed: number;
  variationIndex: number;
  variations: {
    seed: number;
    pngBase64: string;
    rating?: number;
  }[];
  referenceLayerId?: string | undefined;
}

export type MasterBitDepth = 16 | 32;

export interface SmartFilter {
  id: string;
  filter: FilterId;
  params: FilterParams;
  enabled: boolean;
  opacity: number;
}

export interface FrameParams {
  shape: 'rect' | 'ellipse' | 'rounded-rect';
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number | undefined;
  /** Placed image (data) + placement inside the frame. */
  imagePngBase64?: string | undefined;
  fit?: 'cover' | 'contain' | 'fill' | undefined;
  offsetX?: number | undefined;
  offsetY?: number | undefined;
  scale?: number | undefined;
}

export interface ShapeParams {
  shape: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number | undefined;
  sides?: number | undefined;
  points?: number | undefined;
  innerRadius?: number | undefined;
  path?: PathPoint[] | undefined;
  closed?: boolean | undefined;
  fill?:
    | {
        type: 'solid' | 'gradient' | 'none';
        color: Rgb;
        colorB?: Rgb | undefined;
        angle?: number | undefined;
      }
    | undefined;
  stroke?:
    | {
        color: Rgb;
        width: number;
        dash?: number[] | undefined;
        align?: 'inside' | 'center' | 'outside' | undefined;
      }
    | undefined;
  rotation?: number | undefined;
}

export interface TextParams {
  text: string;
  x: number;
  y: number;
  /** Paragraph box; absent/0 width = point type (no wrap). */
  boxWidth?: number | undefined;
  boxHeight?: number | undefined;
  fontFamily: string;
  fontSize: number;
  color: Rgb;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  align?: 'left' | 'center' | 'right' | 'justify' | undefined;
  /** Line height multiple of fontSize; 0/absent = 1.2. */
  lineHeight?: number | undefined;
  /** Extra advance per character, px. */
  letterSpacing?: number | undefined;
  underline?: boolean | undefined;
  strikethrough?: boolean | undefined;
  caps?: 'none' | 'all' | 'small' | 'title' | undefined;
  vertical?: boolean | undefined;
  warp?:
    | {
        style: WarpStyle;
        bend: number;
      }
    | undefined;
  /** OpenType feature tags forced on, e.g. ['liga','frac','smcp']. */
  features?: string[] | undefined;
}

export interface AdjustmentParams {
  brightness?: number | undefined;
  contrast?: number | undefined;
  saturation?: number | undefined;
  hue?: number | undefined;
  lightness?: number | undefined;
  vibrance?: number | undefined;
  exposure?: number | undefined;
  offset?: number | undefined;
  gamma?: number | undefined;
  levels?: number | undefined;
  threshold?: number | undefined;
  inputBlack?: number | undefined;
  inputWhite?: number | undefined;
  outputBlack?: number | undefined;
  outputWhite?: number | undefined;
  curvePoints?:
    | {
        x: number;
        y: number;
      }[]
    | undefined;
  color?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  density?: number | undefined;
  shadows?: number[] | undefined;
  midtones?: number[] | undefined;
  highlights?: number[] | undefined;
  mixer?: number[][] | undefined;
  colorA?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  colorB?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  reverse?: boolean | undefined;
  /** Slice 19 (§34): remaining adjustment parameters. */
  lutGrade?: 'identity' | 'warm' | 'cool' | 'mono' | 'contrast' | undefined;
  selectiveRange?:
    | 'reds'
    | 'yellows'
    | 'greens'
    | 'cyans'
    | 'blues'
    | 'magentas'
    | 'whites'
    | 'neutrals'
    | 'blacks'
    | undefined;
  selectiveCmyk?: number[] | undefined;
  selectiveRelative?: boolean | undefined;
  shadowAmount?: number | undefined;
  highlightAmount?: number | undefined;
  /** Shadows/Highlights (amounts 0..1, tone 0..100, radius px). */
  shadowTone?: number | undefined;
  highlightTone?: number | undefined;
  shadowRadius?: number | undefined;
  highlightRadius?: number | undefined;
  colourCorrection?: number | undefined;
  midtoneContrast?: number | undefined;
  blackClip?: number | undefined;
  whiteClip?: number | undefined;
  /** HDR Toning method + local-adaptation controls (0..100 unless noted). */
  hdrMethod?:
    | 'exposure-gamma'
    | 'highlight-compression'
    | 'equalize-histogram'
    | 'local-adaptation'
    | 'curve'
    | undefined;
  hdrRadius?: number | undefined;
  hdrStrength?: number | undefined;
  hdrDetail?: number | undefined;
  hdrShadow?: number | undefined;
  hdrHighlight?: number | undefined;
  matchMean?: number[] | undefined;
  matchStd?: number[] | undefined;
  replaceFrom?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  replaceTo?:
    | {
        r: number;
        g: number;
        b: number;
      }
    | undefined;
  fuzziness?: number | undefined;
  equalizeCdf?: number[] | undefined;
  variation?:
    | 'more-red'
    | 'more-green'
    | 'more-blue'
    | 'more-cyan'
    | 'more-magenta'
    | 'more-yellow'
    | 'lighter'
    | 'darker'
    | 'more-saturated'
    | 'less-saturated'
    | undefined;
}

export type AdjustmentType =
  | 'brightness-contrast'
  | 'levels'
  | 'curves'
  | 'exposure'
  | 'vibrance'
  | 'hue-saturation'
  | 'color-balance'
  | 'black-white'
  | 'photo-filter'
  | 'channel-mixer'
  | 'invert'
  | 'posterize'
  | 'threshold'
  | 'gradient-map'
  | 'color-lookup'
  | 'selective-color'
  | 'shadows-highlights'
  | 'hdr-toning'
  | 'desaturate'
  | 'match-color'
  | 'replace-color'
  | 'equalize'
  | 'variations';

export interface LayerStyle {
  dropShadow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
        spread?: number | undefined;
      }
    | undefined;
  outerGlow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        size: number;
        spread?: number | undefined;
      }
    | undefined;
  innerShadow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
      }
    | undefined;
  innerGlow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        size: number;
      }
    | undefined;
  stroke?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        size: number;
        position: 'outside' | 'inside' | 'center';
      }
    | undefined;
  colorOverlay?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        blendMode?: BlendMode | undefined;
      }
    | undefined;
  gradientOverlay?:
    | {
        enabled: boolean;
        colorA: RgbLike;
        colorB: RgbLike;
        opacity: number;
        angle: number;
        style: 'linear' | 'radial';
        reverse?: boolean | undefined;
      }
    | undefined;
  satin?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
        invert?: boolean | undefined;
      }
    | undefined;
  bevel?:
    | {
        enabled: boolean;
        depth: number;
        size: number;
        angle: number;
        highlightOpacity: number;
        shadowOpacity: number;
      }
    | undefined;
}

export type RgbLike = {
  r: number;
  g: number;
  b: number;
};

export type FilterId = ClassicFilterId | GalleryFilterId;

export interface FilterParams {
  radius?: number | undefined;
  amount?: number | undefined;
  angle?: number | undefined;
  distance?: number | undefined;
  threshold?: number | undefined;
  seed?: number | undefined;
  monochromatic?: boolean | undefined;
  cellSize?: number | undefined;
  centerX?: number | undefined;
  centerY?: number | undefined;
  offsetX?: number | undefined;
  offsetY?: number | undefined;
  wrap?: 'wrap' | 'repeat' | 'transparent' | undefined;
  kernel?: number[] | undefined;
  kernelScale?: number | undefined;
  kernelOffset?: number | undefined;
}

export interface ImageTypeShapeRgb {
  r: number;
  g: number;
  b: number;
}

export type GalleryFilterId =
  | 'lens-blur'
  | 'shape-blur'
  | 'field-blur'
  | 'iris-blur'
  | 'tilt-shift'
  | 'path-blur'
  | 'spin-blur'
  | 'displace'
  | 'glass'
  | 'ocean-ripple'
  | 'colour-halftone'
  | 'fibers'
  | 'flame'
  | 'lighting-effects'
  | 'picture-frame'
  | 'tree'
  | 'extrude'
  | 'oil-paint'
  | 'tiles'
  | 'hsb-hsl'
  | 'coloured-pencil'
  | 'cutout'
  | 'dry-brush'
  | 'film-grain'
  | 'fresco'
  | 'neon-glow'
  | 'paint-daubs'
  | 'palette-knife'
  | 'plastic-wrap'
  | 'poster-edges'
  | 'rough-pastels'
  | 'smudge-stick'
  | 'sponge'
  | 'underpainting'
  | 'watercolour'
  | 'accented-edges'
  | 'angled-strokes'
  | 'crosshatch'
  | 'dark-strokes'
  | 'ink-outlines'
  | 'spatter'
  | 'sprayed-strokes'
  | 'sumi-e'
  | 'bas-relief'
  | 'chalk-charcoal'
  | 'charcoal'
  | 'chrome'
  | 'conte-crayon'
  | 'graphic-pen'
  | 'halftone-pattern'
  | 'note-paper'
  | 'photocopy'
  | 'plaster'
  | 'reticulation'
  | 'stamp'
  | 'torn-edges'
  | 'water-paper'
  | 'craquelure'
  | 'grain'
  | 'mosaic-tiles'
  | 'patchwork'
  | 'stained-glass'
  | 'texturizer'
  | 'adaptive-wide-angle'
  | 'camera-raw-filter'
  | 'lens-correction'
  | 'liquify'
  | 'vanishing-point';

export type ClassicFilterId =
  | 'average'
  | 'blur'
  | 'blur-more'
  | 'box-blur'
  | 'gaussian-blur'
  | 'motion-blur'
  | 'radial-blur'
  | 'surface-blur'
  | 'smart-blur'
  | 'sharpen'
  | 'sharpen-edges'
  | 'sharpen-more'
  | 'unsharp-mask'
  | 'smart-sharpen'
  | 'add-noise'
  | 'despeckle'
  | 'dust-scratches'
  | 'median'
  | 'reduce-noise'
  | 'mosaic'
  | 'crystallize'
  | 'facet'
  | 'fragment'
  | 'mezzotint'
  | 'pointillize'
  | 'pinch'
  | 'spherize'
  | 'twirl'
  | 'ripple'
  | 'wave'
  | 'zigzag'
  | 'polar-coordinates'
  | 'shear'
  | 'diffuse'
  | 'emboss'
  | 'find-edges'
  | 'solarize'
  | 'trace-contour'
  | 'wind'
  | 'clouds'
  | 'difference-clouds'
  | 'lens-flare'
  | 'custom'
  | 'high-pass'
  | 'maximum'
  | 'minimum'
  | 'offset';

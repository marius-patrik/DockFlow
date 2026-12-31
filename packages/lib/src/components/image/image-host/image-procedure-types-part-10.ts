/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  BitDepth,
  BlendMode,
  ColorMode,
  EdgeProbeResult,
  ImageDocument,
  ImageInteractiveProbe,
  ImageLayersProbeResult,
  ImageMetadataProbe,
  ImagePaintingVerifyProbeResult,
  ImageRetouchVerifyProbeResult,
  ImageTransformProbeResult,
  ImageTypeshapeVerifyProbeResult,
  PreviewAdjustment,
  Probe,
  ProbeResult,
  ProfileExportFormat,
  ProfileFileResult,
  ShapeKind,
  WarpStyle,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart10 {
  adjustmentsCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-adjustments/catalogue').AdjustmentsCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  adjustmentsPreview: {
    kind: 'query';
    input: {
      id: string;
      adjustment:
        | 'black-white'
        | 'colour-balance'
        | 'curves'
        | 'hue-saturation'
        | 'invert'
        | 'levels'
        | 'posterize'
        | 'vibrance';
      amount: number;
    };
    output: {
      adjustment: PreviewAdjustment;
      amount: number;
      width: number;
      height: number;
      meanBefore: number;
      meanAfter: number;
      previewPngBase64: string;
    };
  };
  adjustmentsReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      adjustmentLayers: number;
      adjustmentTypes: Record<string, number>;
      clippedAdjustments: number;
      maskedAdjustments: number;
      colourMode: ColorMode;
      bitDepth: BitDepth;
    };
  };
  blendPreview: {
    kind: 'query';
    input: {
      id: string;
      mode: string;
      opacity: number;
      color: {
        r: number;
        g: number;
        b: number;
      };
    };
    output: {
      mode: import('@dockflow/lib/image/image-layers/blend-maths').LayerBlendMode;
      before: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
      after: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
      previewPngBase64: string;
    };
  };
  colourCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-colour/catalogue').ColourCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  colourPolicy: {
    kind: 'query';
    input: void;
    output: import('@dockflow/lib/image/image-colour/maths').ColourPolicy;
  };
  colourReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      workingSpace: import('@dockflow/lib/image/image-colour/catalogue').WorkingSpace;
      spaces: import('@dockflow/lib/image/image-colour/catalogue').WorkingSpace[];
      authoredProfiles: {
        id: import('@dockflow/lib/image/image-colour/catalogue').AuthoredProfileId;
        name: string;
      }[];
      cmykProfiles: import('@dockflow/lib/image/image-colour/catalogue').CmykProfileDef[];
      grayProfiles: import('@dockflow/lib/image/image-colour/catalogue').GrayProfileDef[];
      profile: import('@dockflow/lib/image/image-colour/icc').ParsedIcc | null;
      proofPresets: import('@dockflow/lib/image/image-colour/maths').ProofPreset[];
      policy: import('@dockflow/lib/image/image-colour/maths').ColourPolicy;
      mismatch: import('@dockflow/lib/image/image-colour/maths').MismatchResolution;
    };
  };
  detailCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-detail/catalogue').DetailCase[];
      summary: {
        cases: number;
        handled: number;
        partial: number;
        groups: string[];
      };
      proofPresets: {
        id: import('@dockflow/lib/image/image-detail/colour').ProofPreset;
        label: string;
      }[];
    };
  };
  detailProofPreview: {
    kind: 'query';
    input: {
      id: string;
      preset:
        | 'achromatopsia'
        | 'deuteranopia'
        | 'internet-srgb'
        | 'legacy-macintosh-rgb'
        | 'legacy-windows-rgb'
        | 'monitor-rgb'
        | 'protanopia'
        | 'tritanopia'
        | 'working-cmyk';
    };
    output: {
      preset: import('@dockflow/lib/image/image-detail/colour').ProofPreset;
      pngBase64: string;
    };
  };
  detailReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      palette: import('@dockflow/lib/image/image-detail/colour').PaletteEntry[];
      paletteSize: number;
      paletteByHue: import('@dockflow/lib/image/image-detail/colour').PaletteEntry[];
      paletteByLuminance: import('@dockflow/lib/image/image-detail/colour').PaletteEntry[];
      histogram: {
        bins: number[];
        negative: number;
        overRange: number;
        min: number;
        max: number;
        total: number;
      };
      exposure: {
        minus2Ev: number;
        zeroEv: number;
        plus2Ev: number;
      };
      proofs: {
        preset: import('@dockflow/lib/image/image-detail/colour').ProofPreset;
        pngBase64: string;
      }[];
      duotonePngBase64: string;
      layerBounds: {
        layers: {
          name: string;
          bounds: import('@dockflow/lib/image/image-detail/catalogue').Rect | null;
          offCanvas: boolean;
          clipped: boolean;
        }[];
        revealAll: {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        trimToContent: {
          x: number;
          y: number;
          width: number;
          height: number;
        } | null;
      };
      scratch: {
        frameBytes: number;
        documentBytes: number;
        historyBytes: number;
        tileBytes: number;
        totalBytes: number;
        totalMb: number;
      };
    };
  };
  documentHealth: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      findings: import('@dockflow/lib/image/image-edge-states/part-01').HealthFinding[];
      layersChecked: number;
    };
  };
  edgeCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-edge-states/part-01').EdgeCase[];
      summary: {
        cases: number;
        handled: number;
        status: number;
        groups: Record<string, number>;
      };
    };
  };
  embedProfileInFile: {
    kind: 'mutation';
    input: {
      dataBase64: string;
      space:
        | 'adobe-rgb'
        | 'display-p3'
        | 'dockflow-cmyk-coated'
        | 'dockflow-cmyk-custom'
        | 'dockflow-cmyk-newsprint'
        | 'dockflow-cmyk-uncoated'
        | 'dockflow-custom-rgb'
        | 'dockflow-gray-dotgain'
        | 'dockflow-gray-gamma'
        | 'prophoto'
        | 'srgb';
      options?:
        | {
            intent?: 0 | 1 | 2 | 3 | undefined;
            lutType?: 'mAB' | 'mft2' | undefined;
            platform?: string | undefined;
            dotGain?: number | undefined;
            inkLimit?: number | undefined;
            gcr?: number | undefined;
            gamma?: number | undefined;
            gridPoints?: number | undefined;
            primaries?: [[number, number], [number, number], [number, number]] | undefined;
            white?: [number, number] | undefined;
            inkColours?:
              | {
                  cyan?: [number, number, number] | undefined;
                  magenta?: [number, number, number] | undefined;
                  yellow?: [number, number, number] | undefined;
                  black?: [number, number, number] | undefined;
                }
              | undefined;
            separation?: 'gcr' | 'ucr' | undefined;
            ucr?: number | undefined;
            blackGeneration?: number | undefined;
            uca?: number | undefined;
            spotInkColour?: [number, number, number] | undefined;
            spotDotGain?: number | undefined;
          }
        | undefined;
    };
    output: ProfileFileResult;
  };
  exportColourTable: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      dataBase64: string;
      colours: number;
      bytes: number;
    };
  };
  exportPdfX: {
    kind: 'mutation';
    input: {
      id: string;
      outputIntent?: string | undefined;
      iccProfileBase64?: string | undefined;
      marks?: boolean | undefined;
      spotPlatePages?: boolean | undefined;
      bleedMm?: number | undefined;
    };
    output: {
      dataBase64: string;
      bytes: number;
      outputIntent: string;
      spotPlates: string[];
      validation: {
        facts: import('@dockflow/lib/image/image-prepress').PdfFacts;
        rules: import('@dockflow/lib/image/image-prepress').ValidationRule[];
        passed: number;
        warnings: number;
        failed: number;
        note: string;
      };
    };
  };
  exportWithMetadata: {
    kind: 'query';
    input: {
      id: string;
      format: 'jpeg' | 'png';
      policy: 'all' | 'contact' | 'copyright' | 'none';
    };
    output: {
      format: 'jpeg' | 'png';
      policy: import('@dockflow/lib/image/image-metadata/containers-policy').MetadataPolicy;
      bytes: number;
      keptFields: string[];
      embeddedTitle: string | null;
      base64: string;
    };
  };
  exportWithProfile: {
    kind: 'query';
    input: {
      id: string;
      format: 'avif' | 'jpeg' | 'jxl' | 'png' | 'psb' | 'psd' | 'tiff' | 'webp';
      space:
        | 'adobe-rgb'
        | 'display-p3'
        | 'dockflow-cmyk-coated'
        | 'dockflow-cmyk-custom'
        | 'dockflow-cmyk-newsprint'
        | 'dockflow-cmyk-uncoated'
        | 'dockflow-custom-rgb'
        | 'dockflow-gray-dotgain'
        | 'dockflow-gray-gamma'
        | 'prophoto'
        | 'srgb';
    };
    output: {
      format: ProfileExportFormat;
      space: import('@dockflow/lib/image/image-colour/catalogue').WorkingSpaceId;
      profileName: string;
      profileBytes: number;
      bytes: number;
      embeddedName: string | null;
      base64: string;
    };
  };
  halftonePlate: {
    kind: 'query';
    input: {
      id: string;
      channel?: string | undefined;
      frequencyLpi?: number | undefined;
      angleDeg?: number | undefined;
      shape?: 'diamond' | 'ellipse' | 'line' | 'round' | 'square' | undefined;
    };
    output: {
      channel: string;
      frequencyLpi: number;
      angleDeg: number;
      shape: import('@dockflow/lib/image/image-prepress').DotShape;
      cellPx: number;
      coveragePct: number;
      meanTonePct: number;
      pngBase64: string;
      screen: {
        screens: {
          channel: string;
          frequencyLpi: number;
          angleDeg: number;
          shape: import('@dockflow/lib/image/image-prepress').DotShape;
          greyLevels: number;
          cellPx: number;
        }[];
        deviceDpi: number;
        warnings: string[];
      };
    };
  };
  importImageFromUrl: {
    kind: 'mutation';
    input: {
      id?: string | undefined;
      url: string;
      linked?: boolean | undefined;
    };
    output: ImageDocument;
  };
  interactiveCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-interactive/catalogue').InteractiveCase[];
      summary: {
        cases: number;
        handled: number;
        partial: number;
      };
    };
  };
  interactiveReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      sampling: {
        centreWeight: number;
        cornerWeight: number;
        maskPngBase64: string;
      };
      mixer: {
        reservoirBefore: import('@dockflow/lib/image/image-interactive/type-painting').MixerReservoir;
        reservoirAfter: import('@dockflow/lib/image/image-interactive/type-painting').MixerReservoir;
        pngBase64: string;
      };
      presence: import('@dockflow/lib/image/image-interactive/collab-a11y-session').PresenceSnapshot;
      announcements: {
        locale: 'cs' | 'en' | 'sk';
        tool: string;
        layer: string;
        slider: string;
      }[];
      keyboard: {
        ok: boolean;
        steps: number;
        pointerOnly: string[];
      };
    };
  };
  layersCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-layers/catalogue').LayersCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  layersReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      visible: number;
      clipped: number;
      grouped: number;
      groups: number;
      masked: number;
      kinds: Record<string, number>;
      blendModes: Record<string, number>;
      stack: {
        name: string;
        kind:
          | 'adjustment'
          | 'fill'
          | 'frame'
          | 'generative'
          | 'raster'
          | 'shape'
          | 'smart'
          | 'text';
        visible: boolean;
        opacity: number;
        fillOpacity: number;
        blendMode: BlendMode;
        clipped: boolean;
        group: string | null;
      }[];
      composite: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
    };
  };
  metadataCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-metadata/catalogue').MetadataCase[];
      summary: {
        cases: number;
        handled: number;
        partial: number;
      };
    };
  };
  metadataReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      info: import('@dockflow/lib/image/image-metadata/catalogue').FileInfo;
      width: number;
      height: number;
      layers: number;
      xmp: string;
      xmpBytes: number;
      exifBytes: number;
      iptcBytes: number;
      policies: {
        policy: import('@dockflow/lib/image/image-metadata/containers-policy').MetadataPolicy;
        keptFields: string[];
      }[];
      editLog: {
        entries: number;
        session: string[];
        detailed: string[];
      };
      provenance: import('@dockflow/lib/image/image-metadata/containers-policy').ProvenanceManifest;
    };
  };
  mixerStroke: {
    kind: 'query';
    input: {
      id: string;
      wet?: number | undefined;
      mix?: number | undefined;
      flow?: number | undefined;
      load?: number | undefined;
    };
    output: {
      params: import('@dockflow/lib/image/image-interactive/type-painting').MixerParams & {
        load?: number;
      };
      reservoirBefore: import('@dockflow/lib/image/image-interactive/type-painting').MixerReservoir;
      reservoirAfter: import('@dockflow/lib/image/image-interactive/type-painting').MixerReservoir;
      pngBase64: string;
    };
  };
  paintingCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-painting/catalogue').PaintingCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  paintingPreview: {
    kind: 'query';
    input: {
      id: string;
      symmetry:
        | 'circle'
        | 'diagonal'
        | 'dual-axis'
        | 'horizontal'
        | 'mandala'
        | 'parallel'
        | 'radial'
        | 'spiral'
        | 'vertical'
        | 'wavy';
      hardness: number;
      size: number;
    };
    output: {
      symmetry: import('@dockflow/lib/image/image-painting').SymmetryMode;
      hardness: number;
      size: number;
      width: number;
      height: number;
      dabs: number;
      stamped: number;
      coverage: number;
      previewPngBase64: string;
    };
  };
  paintingReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      visibleLayers: number;
      maskedLayers: number;
      rasterLayers: number;
      hasSelection: boolean;
      paintablePixels: number;
      colourMode: ColorMode;
      bitDepth: BitDepth;
    };
  };
  parseProfile: {
    kind: 'query';
    input: {
      base64: string;
    };
    output:
      | {
          container: 'unknown';
          profile: null;
          recognisedSpaceId: null;
          recognisedProfile: null;
        }
      | {
          container: 'icc';
          profile: import('@dockflow/lib/image/image-colour/icc').ParsedIcc | null;
          recognisedSpaceId:
            | import('@dockflow/lib/image/image-colour/catalogue').WorkingSpaceId
            | null;
          recognisedProfile:
            | import('@dockflow/lib/image/image-colour/profiles').RecognisedIccProfile
            | null;
        }
      | {
          container:
            | 'jxl'
            | 'png'
            | import('@dockflow/lib/image/image-colour/containers').IccContainerFormat;
          profile: import('@dockflow/lib/image/image-colour/icc').ParsedIcc | null;
          recognisedSpaceId:
            | import('@dockflow/lib/image/image-colour/catalogue').WorkingSpaceId
            | null;
          recognisedProfile:
            | import('@dockflow/lib/image/image-colour/profiles').RecognisedIccProfile
            | null;
        };
  };
  prepressCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-prepress').PrepressCase[];
      summary: {
        cases: number;
        handled: number;
        status: number;
      };
    };
  };
  prepressReport: {
    kind: 'query';
    input: {
      id: string;
      inkLimitPct?: number | undefined;
    };
    output: {
      width: number;
      height: number;
      resolutionPpi: number;
      colorMode: ColorMode;
      proofPngBase64: string;
      overprintPngBase64: string;
      plates: {
        channel: string;
        coveragePct: number;
        pngBase64: string;
      }[];
      ink: {
        pixels: number;
        coveragePct: number[];
        maxInkPct: number;
        meanInkPct: number;
        overLimitPct: number;
        richBlackPct: number;
        inkLimitPct: number;
      };
      richBlacks: {
        id: string;
        label: string;
        cmyk: import('@dockflow/lib/image/image-prepress').Cmyk;
        note: string;
        totalInkPct: number;
        overLimit: boolean;
      }[];
      screens: {
        screens: {
          channel: string;
          frequencyLpi: number;
          angleDeg: number;
          shape: import('@dockflow/lib/image/image-prepress').DotShape;
          greyLevels: number;
          cellPx: number;
        }[];
        deviceDpi: number;
        warnings: string[];
      };
    };
  };
  recoverOpen: {
    kind: 'mutation';
    input: {
      name: string;
      dataBase64: string;
    };
    output: {
      diagnosis: import('@dockflow/lib/image/image-edge-states/part-01').OpenDiagnosis;
      salvaged: 'composite' | 'full' | 'header-only' | 'layers' | 'none';
      doc: ImageDocument | null;
    };
  };
  refineSelection: {
    kind: 'query';
    input: {
      id: string;
      radius: number;
      smartRadius: boolean;
      contrast: number;
      shiftEdge: number;
      feather: number;
    };
    output: {
      before: import('@dockflow/lib/image/image-selection/mask-maths').MaskStats;
      after: import('@dockflow/lib/image/image-selection/mask-maths').MaskStats;
      contourSegments: number;
      previewPngBase64: string;
    };
  };
  retouchCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-retouch/catalogue').RetouchCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  retouchReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      layerKinds: Record<string, number>;
      maskedLayers: number;
      clippedLayers: number;
      adjustmentLayers: number;
      colourMode: ColorMode;
      bitDepth: BitDepth;
    };
  };
  saveColourPolicy: {
    kind: 'mutation';
    input: {
      policy: {
        rgb?: 'ask' | 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
        cmyk?: 'ask' | 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
        gray?: 'ask' | 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
        askOnMismatch?: boolean | undefined;
        askOnMissing?: boolean | undefined;
        exceptions?:
          | Record<string, 'ask' | 'assign' | 'convert' | 'discard' | 'use-embedded'>
          | undefined;
      };
    };
    output: import('@dockflow/lib/image/image-colour/maths').ColourPolicy;
  };
  selectionCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-selection/catalogue').SelectionCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  selectionReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      hasSelection: boolean;
      kind: 'ellipse' | 'mask' | 'polygon' | 'rect' | null;
      inverted: boolean;
      feather: number;
      stats: import('@dockflow/lib/image/image-selection/mask-maths').MaskStats;
      contourSegments: number;
      contourLength: number;
      channelBytes: number;
      ranges: {
        skinToneCoverage: number;
        focusCoverage: number;
      };
    };
  };
  stripProfileFromFile: {
    kind: 'mutation';
    input: {
      dataBase64: string;
    };
    output: ProfileFileResult;
  };
  transformCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-transform/catalogue').TransformCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  transformReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      contentBounds: {
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
        width: number;
        height: number;
      } | null;
      centroid: {
        x: number;
        y: number;
      } | null;
      composite: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
      warpPresets: (
        | 'arc'
        | 'arch'
        | 'bulge'
        | 'cylinder'
        | 'fish'
        | 'flag'
        | 'inflate'
        | 'squeeze'
        | 'twist'
        | 'wave'
      )[];
    };
  };
  trapPreview: {
    kind: 'query';
    input: {
      id: string;
      widthPt?: number | undefined;
    };
    output: {
      widthPt: number;
      widthPx: number;
      trappedPixels: number;
      pngBase64: string;
    };
  };
  typeShapeCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-typeshape/catalogue').TypeShapeCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  typeShapePreview: {
    kind: 'query';
    input: {
      id: string;
      shape: 'ellipse' | 'polygon' | 'rounded-rect' | 'star';
      warp: 'arc' | 'bulge' | 'none' | 'twist' | 'wave';
      bend: number;
    };
    output: {
      shape: 'ellipse' | 'polygon' | 'rounded-rect' | 'star';
      warp: 'arc' | 'bulge' | 'none' | 'twist' | 'wave';
      bend: number;
      shapePngBase64: string;
      textPngBase64: string;
      overflow: string;
    };
  };
  typeShapeReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      textLayers: number;
      shapeLayers: number;
      frameLayers: number;
      fonts: string[];
      warpStyles: WarpStyle[];
      shapeKinds: ShapeKind[];
      paragraphType: number;
      pointType: number;
      overflow: {
        layer: string;
        overflow: string;
      }[];
    };
  };
  verifyAdjustments: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ProbeResult[];
    };
  };
  verifyColour: {
    kind: 'query';
    input: void;
    output: {
      passed: number;
      total: number;
      results: Probe[];
    };
  };
  verifyDetail: {
    kind: 'query';
    input: void;
    output: {
      results: {
        id: string;
        title: string;
        group: string;
        status: 'handled' | 'partial';
        pass: boolean;
        evidence: string;
      }[];
      passed: number;
      total: number;
    };
  };
  verifyEdgeStates: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: EdgeProbeResult[];
    };
  };
  verifyInteractive: {
    kind: 'query';
    input: void;
    output: {
      passed: number;
      total: number;
      results: ImageInteractiveProbe[];
    };
  };
  verifyLayers: {
    kind: 'query';
    input: void;
    output: {
      passed: number;
      total: number;
      results: ImageLayersProbeResult[];
    };
  };
  verifyMetadata: {
    kind: 'query';
    input: void;
    output: {
      passed: number;
      total: number;
      results: ImageMetadataProbe[];
    };
  };
  verifyPainting: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImagePaintingVerifyProbeResult[];
    };
  };
  verifyPrepress: {
    kind: 'query';
    input: void;
    output: {
      results: {
        id: string;
        label: string;
        pass: boolean;
        evidence: string;
      }[];
      passed: number;
      total: number;
    };
  };
  verifyRetouch: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImageRetouchVerifyProbeResult[];
    };
  };
  verifySelection: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: {
        id: string;
        title: string;
        status: import('@dockflow/lib/image/image-selection/catalogue').SelectionStatus;
        pass: boolean;
        evidence: string;
      }[];
    };
  };
  verifyTransform: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImageTransformProbeResult[];
    };
  };
  verifyTypeShape: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImageTypeshapeVerifyProbeResult[];
    };
  };
  videoFramesToLayers: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      dataBase64: string;
      fps?: number | undefined;
      count?: number | undefined;
      start?: number | undefined;
      end?: number | undefined;
    };
    output: ImageDocument;
  };
  warpPreview: {
    kind: 'query';
    input: {
      id: string;
      preset: string;
      bend: number;
    };
    output: {
      preset:
        | 'arc'
        | 'arch'
        | 'bulge'
        | 'cylinder'
        | 'fish'
        | 'flag'
        | 'inflate'
        | 'squeeze'
        | 'twist'
        | 'wave';
      bend: number;
      before: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
      after: {
        pixels: number;
        coverage: number;
        transparentFraction: number;
        opaqueFraction: number;
        meanColour: [number, number, number];
      };
      previewPngBase64: string;
    };
  };
}

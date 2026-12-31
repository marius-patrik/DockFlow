/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  BitDepth,
  ColorMode,
  DuotoneInk,
  ImageDocument,
  ImageSelection,
  ImageSnapshot,
  ProofSetup,
  ProvenanceRecord,
  RawMask,
  RawPreset,
  RawSettings,
  Rgb,
  WorkingProfile,
  WorkPath,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart01 {
  addAdjustmentLayer: {
    kind: 'mutation';
    input: {
      id: string;
      type:
        | 'black-white'
        | 'brightness-contrast'
        | 'channel-mixer'
        | 'color-balance'
        | 'color-lookup'
        | 'curves'
        | 'desaturate'
        | 'equalize'
        | 'exposure'
        | 'gradient-map'
        | 'hdr-toning'
        | 'hue-saturation'
        | 'invert'
        | 'levels'
        | 'match-color'
        | 'photo-filter'
        | 'posterize'
        | 'replace-color'
        | 'selective-color'
        | 'shadows-highlights'
        | 'threshold'
        | 'variations'
        | 'vibrance';
      params?: Record<string, unknown> | undefined;
      clipped?: boolean | undefined;
    };
    output: ImageDocument;
  };
  addFillLayer: {
    kind: 'mutation';
    input: {
      id: string;
      fill: {
        type: 'gradient' | 'solid';
        color: {
          r: number;
          g: number;
          b: number;
        };
        colorB?:
          | {
              r: number;
              g: number;
              b: number;
            }
          | undefined;
        angle?: number | undefined;
        style?: 'linear' | 'radial' | undefined;
        reverse?: boolean | undefined;
      };
      clipped?: boolean | undefined;
    };
    output: ImageDocument;
  };
  addLayer: {
    kind: 'mutation';
    input: {
      id: string;
      name?: string | undefined;
    };
    output: ImageDocument;
  };
  addMask: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      mode: 'hide' | 'reveal' | 'selection';
    };
    output: ImageDocument;
  };
  adjust: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      brightness?: number | undefined;
      contrast?: number | undefined;
      saturation?: number | undefined;
      hue?: number | undefined;
      invert?: boolean | undefined;
      grayscale?: boolean | undefined;
    };
    output: ImageDocument;
  };
  applyMask: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  brushStroke: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      points: {
        x: number;
        y: number;
      }[];
      size: number;
      hardness: number;
      color: {
        r: number;
        g: number;
        b: number;
      };
      opacity: number;
      erase?: boolean | undefined;
      target?: 'layer' | 'mask' | undefined;
    };
    output: ImageDocument;
  };
  composite: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      dataBase64: string;
    };
  };
  convertToSmartObject: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  create: {
    kind: 'mutation';
    input: {
      name: string;
      width: number;
      height: number;
      background?: 'black' | 'color' | 'transparent' | 'white' | undefined;
      backgroundColor?:
        | {
            r: number;
            g: number;
            b: number;
          }
        | undefined;
      resolution?: number | undefined;
    };
    output: ImageDocument;
  };
  crop: {
    kind: 'mutation';
    input: {
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    };
    output: ImageDocument;
  };
  deleteLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  deleteMask: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  duplicateLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  exportImage: {
    kind: 'mutation';
    input: {
      id: string;
      format: 'avif' | 'exr' | 'gif' | 'hdr' | 'jpeg' | 'png' | 'tiff' | 'webp';
      quality?: number | undefined;
      scale?: number | undefined;
      exrPixelType?: 'float' | 'half' | undefined;
      exrCompression?: 'none' | 'rle' | 'zip' | 'zips' | undefined;
      exrAlpha?: boolean | undefined;
      hdrRle?: boolean | undefined;
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  exportPng: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  fill: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      color: {
        r: number;
        g: number;
        b: number;
      };
      opacity: number;
    };
    output: ImageDocument;
  };
  flatten: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  get: {
    kind: 'query';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  gradient: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      from: {
        x: number;
        y: number;
      };
      to: {
        x: number;
        y: number;
      };
      colorA: {
        r: number;
        g: number;
        b: number;
      };
      colorB: {
        r: number;
        g: number;
        b: number;
      };
      style: 'linear' | 'radial';
      opacity: number;
      reverse?: boolean | undefined;
    };
    output: ImageDocument;
  };
  importImage: {
    kind: 'mutation';
    input: {
      name: string;
      dataBase64: string;
    };
    output: ImageDocument;
  };
  invertMask: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  invertSelection: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  list: {
    kind: 'query';
    input:
      | {
          cursor?: string | undefined;
          limit?: number | undefined;
        }
      | undefined;
    output: {
      items: {
        id: string;
        name: string;
        width: number;
        height: number;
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
        colorMode?: ColorMode | undefined;
        bitDepth?: BitDepth | undefined;
        profile?: WorkingProfile | undefined;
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
        paths?: WorkPath[] | undefined;
        rawPresets?: RawPreset[] | undefined;
        rawSnapshots?:
          | {
              id: string;
              name: string;
              settings: RawSettings;
              masks: RawMask[];
            }[]
          | undefined;
        provenance?: ProvenanceRecord[] | undefined;
        aiPromptHistory?: string[] | undefined;
        measurementScale?:
          | import('@dockflow/lib/image/image-analysis').MeasurementScale
          | null
          | undefined;
        colorSamplers?: import('@dockflow/lib/image/image-analysis').ColorSampler[] | undefined;
        countGroups?: import('@dockflow/lib/image/image-analysis').CountGroup[] | undefined;
        measurements?: import('@dockflow/lib/image/image-analysis').MeasurementEntry[] | undefined;
        historyOptions?: import('@dockflow/lib/image/image-analysis').HistoryOptions | undefined;
        snapshots?: ImageSnapshot[] | undefined;
        editLog?:
          | {
              at: string;
              action: string;
            }[]
          | undefined;
        timeline?: import('@dockflow/lib/image/image-timeline').ImageTimeline | undefined;
        variables?: import('@dockflow/lib/image/image-timeline').ImageVariable[] | undefined;
        dataSets?: import('@dockflow/lib/image/image-timeline').DataSet[] | undefined;
        automation?: import('@dockflow/lib/image/image-automation').AutomationState | undefined;
        altText?: string | null | undefined;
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
        layerCount: number;
        ownerId: string;
        sharedRole: string;
      }[];
      nextCursor: string | null;
    };
  };
  mergeDown: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  moveLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      direction: 'down' | 'up';
    };
    output: ImageDocument;
  };
  openPsd: {
    kind: 'mutation';
    input: {
      name: string;
      dataBase64: string;
      profileAction?: 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
      workingSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
    };
    output: ImageDocument;
  };
  resizeCanvas: {
    kind: 'mutation';
    input: {
      id: string;
      width: number;
      height: number;
      anchor?: 'center' | 'e' | 'n' | 'ne' | 'nw' | 's' | 'se' | 'sw' | 'w' | undefined;
    };
    output: ImageDocument;
  };
  resizeImage: {
    kind: 'mutation';
    input: {
      id: string;
      width: number;
      height: number;
    };
    output: ImageDocument;
  };
  rotate: {
    kind: 'mutation';
    input: {
      id: string;
      op: '180' | 'ccw' | 'cw' | 'flipH' | 'flipV';
    };
    output: ImageDocument;
  };
  sampleColor: {
    kind: 'query';
    input: {
      id: string;
      x: number;
      y: number;
      size?: number | undefined;
      layerId?: string | undefined;
    };
    output: Rgb & {
      a: number;
      hex: string;
    };
  };
  savePsd: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  setLayerStyle: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      styles: Record<string, unknown> | null;
    };
    output: ImageDocument;
  };
  setSelection: {
    kind: 'mutation';
    input: {
      id: string;
      selection: {
        kind: 'ellipse' | 'polygon' | 'rect';
        x: number;
        y: number;
        width: number;
        height: number;
        points?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        inverted?: boolean | undefined;
        feather?: number | undefined;
      } | null;
    };
    output: ImageDocument;
  };
  transformLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      dx?: number | undefined;
      dy?: number | undefined;
      scaleX?: number | undefined;
      scaleY?: number | undefined;
      rotate?: number | undefined;
      flipH?: boolean | undefined;
      flipV?: boolean | undefined;
    };
    output: ImageDocument;
  };
  trim: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  updateLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      name?: string | undefined;
      visible?: boolean | undefined;
      opacity?: number | undefined;
      blendMode?:
        | 'color'
        | 'color-burn'
        | 'color-dodge'
        | 'darken'
        | 'darker-color'
        | 'difference'
        | 'dissolve'
        | 'divide'
        | 'exclusion'
        | 'hard-light'
        | 'hard-mix'
        | 'hue'
        | 'lighten'
        | 'lighter-color'
        | 'linear-burn'
        | 'linear-dodge'
        | 'linear-light'
        | 'luminosity'
        | 'multiply'
        | 'normal'
        | 'overlay'
        | 'pin-light'
        | 'saturation'
        | 'screen'
        | 'soft-light'
        | 'subtract'
        | 'vivid-light'
        | undefined;
      maskEnabled?: boolean | undefined;
      clipped?: boolean | undefined;
      fillOpacity?: number | undefined;
      locked?: boolean | undefined;
      colorLabel?: string | null | undefined;
      groupId?: string | null | undefined;
      groupName?: string | undefined;
    };
    output: ImageDocument;
  };
}

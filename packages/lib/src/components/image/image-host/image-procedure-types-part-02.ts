/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type { ImageDocument } from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart02 {
  addFrameLayer: {
    kind: 'mutation';
    input: {
      id: string;
      frame: {
        shape: 'ellipse' | 'rect' | 'rounded-rect';
        x: number;
        y: number;
        width: number;
        height: number;
        radius?: number | undefined;
        imagePngBase64?: string | undefined;
        fit?: 'contain' | 'cover' | 'fill' | undefined;
        offsetX?: number | undefined;
        offsetY?: number | undefined;
        scale?: number | undefined;
      };
    };
    output: ImageDocument;
  };
  addShapeLayer: {
    kind: 'mutation';
    input: {
      id: string;
      shape: {
        shape: 'custom-path' | 'ellipse' | 'line' | 'polygon' | 'rect' | 'rounded-rect' | 'star';
        x: number;
        y: number;
        width: number;
        height: number;
        radius?: number | undefined;
        sides?: number | undefined;
        points?: number | undefined;
        innerRadius?: number | undefined;
        path?:
          | {
              x: number;
              y: number;
              inX?: number | undefined;
              inY?: number | undefined;
              outX?: number | undefined;
              outY?: number | undefined;
            }[]
          | undefined;
        closed?: boolean | undefined;
        fill?:
          | {
              type: 'gradient' | 'none' | 'solid';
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
            }
          | undefined;
        stroke?:
          | {
              color: {
                r: number;
                g: number;
                b: number;
              };
              width: number;
              dash?: number[] | undefined;
              align?: 'center' | 'inside' | 'outside' | undefined;
            }
          | undefined;
        rotation?: number | undefined;
      };
    };
    output: ImageDocument;
  };
  addTextLayer: {
    kind: 'mutation';
    input: {
      id: string;
      text: {
        text: string;
        x: number;
        y: number;
        boxWidth?: number | undefined;
        boxHeight?: number | undefined;
        fontFamily: string;
        fontSize: number;
        color: {
          r: number;
          g: number;
          b: number;
        };
        bold?: boolean | undefined;
        italic?: boolean | undefined;
        align?: 'center' | 'justify' | 'left' | 'right' | undefined;
        lineHeight?: number | undefined;
        letterSpacing?: number | undefined;
        underline?: boolean | undefined;
        strikethrough?: boolean | undefined;
        caps?: 'all' | 'none' | 'small' | 'title' | undefined;
        vertical?: boolean | undefined;
        warp?:
          | {
              style:
                | 'arc'
                | 'arch'
                | 'bulge'
                | 'fish'
                | 'flag'
                | 'none'
                | 'rise'
                | 'squeeze'
                | 'twist'
                | 'wave';
              bend: number;
            }
          | undefined;
        features?: string[] | undefined;
      };
    };
    output: ImageDocument;
  };
  applyComp: {
    kind: 'mutation';
    input: {
      id: string;
      compId: string;
    };
    output: ImageDocument;
  };
  applyFilter: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      filter:
        | 'accented-edges'
        | 'adaptive-wide-angle'
        | 'add-noise'
        | 'angled-strokes'
        | 'average'
        | 'bas-relief'
        | 'blur'
        | 'blur-more'
        | 'box-blur'
        | 'camera-raw-filter'
        | 'chalk-charcoal'
        | 'charcoal'
        | 'chrome'
        | 'clouds'
        | 'colour-halftone'
        | 'coloured-pencil'
        | 'conte-crayon'
        | 'craquelure'
        | 'crosshatch'
        | 'crystallize'
        | 'custom'
        | 'cutout'
        | 'dark-strokes'
        | 'despeckle'
        | 'difference-clouds'
        | 'diffuse'
        | 'displace'
        | 'dry-brush'
        | 'dust-scratches'
        | 'emboss'
        | 'extrude'
        | 'facet'
        | 'fibers'
        | 'field-blur'
        | 'film-grain'
        | 'find-edges'
        | 'flame'
        | 'fragment'
        | 'fresco'
        | 'gaussian-blur'
        | 'glass'
        | 'grain'
        | 'graphic-pen'
        | 'halftone-pattern'
        | 'high-pass'
        | 'hsb-hsl'
        | 'ink-outlines'
        | 'iris-blur'
        | 'lens-blur'
        | 'lens-correction'
        | 'lens-flare'
        | 'lighting-effects'
        | 'liquify'
        | 'maximum'
        | 'median'
        | 'mezzotint'
        | 'minimum'
        | 'mosaic'
        | 'mosaic-tiles'
        | 'motion-blur'
        | 'neon-glow'
        | 'note-paper'
        | 'ocean-ripple'
        | 'offset'
        | 'oil-paint'
        | 'paint-daubs'
        | 'palette-knife'
        | 'patchwork'
        | 'path-blur'
        | 'photocopy'
        | 'picture-frame'
        | 'pinch'
        | 'plaster'
        | 'plastic-wrap'
        | 'pointillize'
        | 'polar-coordinates'
        | 'poster-edges'
        | 'radial-blur'
        | 'reduce-noise'
        | 'reticulation'
        | 'ripple'
        | 'rough-pastels'
        | 'shape-blur'
        | 'sharpen'
        | 'sharpen-edges'
        | 'sharpen-more'
        | 'shear'
        | 'smart-blur'
        | 'smart-sharpen'
        | 'smudge-stick'
        | 'solarize'
        | 'spatter'
        | 'spherize'
        | 'spin-blur'
        | 'sponge'
        | 'sprayed-strokes'
        | 'stained-glass'
        | 'stamp'
        | 'sumi-e'
        | 'surface-blur'
        | 'texturizer'
        | 'tiles'
        | 'tilt-shift'
        | 'torn-edges'
        | 'trace-contour'
        | 'tree'
        | 'twirl'
        | 'underpainting'
        | 'unsharp-mask'
        | 'vanishing-point'
        | 'water-paper'
        | 'watercolour'
        | 'wave'
        | 'wind'
        | 'zigzag';
      params?:
        | {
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
            wrap?: 'repeat' | 'transparent' | 'wrap' | undefined;
            kernel?: number[] | undefined;
            kernelScale?: number | undefined;
            kernelOffset?: number | undefined;
          }
        | undefined;
      asSmartFilter?: boolean | undefined;
      opacity?: number | undefined;
    };
    output: ImageDocument;
  };
  assignProfile: {
    kind: 'mutation';
    input: {
      id: string;
      profile: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb';
    };
    output: ImageDocument;
  };
  contentAwareFill: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      output?: 'current' | 'new-layer' | undefined;
    };
    output: ImageDocument;
  };
  convertMode: {
    kind: 'mutation';
    input: {
      id: string;
      mode:
        | 'bitmap'
        | 'cmyk'
        | 'duotone'
        | 'grayscale'
        | 'indexed'
        | 'lab'
        | 'multichannel'
        | 'rgb';
      flatten?: boolean | undefined;
      colors?: number | undefined;
      dither?: 'diffusion' | 'none' | 'pattern' | undefined;
      method?: 'diffusion' | 'halftone' | 'pattern' | 'threshold' | undefined;
      threshold?: number | undefined;
      inkLimit?: number | undefined;
      inks?:
        | {
            color: {
              r: number;
              g: number;
              b: number;
            };
            gamma?: number | undefined;
          }[]
        | undefined;
    };
    output: ImageDocument;
  };
  convertProfile: {
    kind: 'mutation';
    input: {
      id: string;
      profile: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb';
      intent?: 'absolute' | 'perceptual' | 'relative' | 'saturation' | undefined;
    };
    output: ImageDocument;
  };
  createComp: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
    };
    output: ImageDocument;
  };
  deletePath: {
    kind: 'mutation';
    input: {
      id: string;
      pathId: string;
    };
    output: ImageDocument;
  };
  deleteSmartFilter: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      filterId: string;
    };
    output: ImageDocument;
  };
  exportPdf: {
    kind: 'mutation';
    input: {
      id: string;
      marks?: boolean | undefined;
      outputIntent?: string | undefined;
      quality?: number | undefined;
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  fonts: {
    kind: 'query';
    input: void;
    output: {
      family: string;
      styles: string[];
    }[];
  };
  glyphs: {
    kind: 'query';
    input: {
      family: string;
      query?: string | undefined;
      offset?: number | undefined;
      limit?: number | undefined;
    };
    output: {
      glyphs: {
        char: string;
        codepoint: number;
        name: string;
      }[];
      total: number;
      features: string[];
      axes: Record<string, unknown>;
    };
  };
  histogram: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      bins: {
        r: number[];
        g: number[];
        b: number[];
        luminance: number[];
      };
      pixels: number;
      mean: number;
      median: number;
      stddev: number;
      clippedShadowPct: number;
      clippedHighlightPct: number;
    };
  };
  patch: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      offset: {
        x: number;
        y: number;
      } | null;
      transparent?: boolean | undefined;
    };
    output: ImageDocument;
  };
  proofPreview: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      pngBase64: string;
      outOfGamutPct: number;
      maxInkPct: number;
      meanInkPct: number;
    };
  };
  rasterizeLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  retouchStroke: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      tool:
        | 'blur'
        | 'burn'
        | 'clone'
        | 'dodge'
        | 'heal'
        | 'liquify-bloat'
        | 'liquify-forward'
        | 'liquify-pucker'
        | 'liquify-twirl'
        | 'red-eye'
        | 'sharpen'
        | 'smudge'
        | 'sponge-desaturate'
        | 'sponge-saturate'
        | 'spot-heal';
      points: {
        x: number;
        y: number;
      }[];
      size: number;
      hardness: number;
      strength: number;
      source?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      range?: 'highlights' | 'midtones' | 'shadows' | undefined;
      amount?: number | undefined;
    };
    output: ImageDocument;
  };
  saveForWeb: {
    kind: 'mutation';
    input: {
      id: string;
      format: 'gif' | 'jpeg' | 'png' | 'webp';
      quality?: number | undefined;
      width?: number | undefined;
      colors?: number | undefined;
      matte?:
        | {
            r: number;
            g: number;
            b: number;
          }
        | undefined;
      convertToSrgb?: boolean | undefined;
    };
    output: {
      name: string;
      dataBase64: string;
      bytes: number;
      width: number;
      height: number;
    };
  };
  setProof: {
    kind: 'mutation';
    input: {
      id: string;
      proof: {
        simulate: 'adobe-rgb' | 'cmyk' | 'display-p3' | 'prophoto' | 'srgb';
        intent: 'absolute' | 'perceptual' | 'relative' | 'saturation';
        simulatePaper: boolean;
        simulateBlackInk: boolean;
        gamutWarning: boolean;
      } | null;
    };
    output: ImageDocument;
  };
  stampVisible: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  strokePath: {
    kind: 'mutation';
    input: {
      id: string;
      pathId?: string | undefined;
      path?:
        | {
            points: {
              x: number;
              y: number;
              inX?: number | undefined;
              inY?: number | undefined;
              outX?: number | undefined;
              outY?: number | undefined;
            }[];
            closed: boolean;
          }
        | undefined;
      color: {
        r: number;
        g: number;
        b: number;
      };
      width: number;
      fill?:
        | {
            r: number;
            g: number;
            b: number;
          }
        | undefined;
    };
    output: ImageDocument;
  };
  updateShape: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      shape: {
        shape: 'custom-path' | 'ellipse' | 'line' | 'polygon' | 'rect' | 'rounded-rect' | 'star';
        x: number;
        y: number;
        width: number;
        height: number;
        radius?: number | undefined;
        sides?: number | undefined;
        points?: number | undefined;
        innerRadius?: number | undefined;
        path?:
          | {
              x: number;
              y: number;
              inX?: number | undefined;
              inY?: number | undefined;
              outX?: number | undefined;
              outY?: number | undefined;
            }[]
          | undefined;
        closed?: boolean | undefined;
        fill?:
          | {
              type: 'gradient' | 'none' | 'solid';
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
            }
          | undefined;
        stroke?:
          | {
              color: {
                r: number;
                g: number;
                b: number;
              };
              width: number;
              dash?: number[] | undefined;
              align?: 'center' | 'inside' | 'outside' | undefined;
            }
          | undefined;
        rotation?: number | undefined;
      };
    };
    output: ImageDocument;
  };
  updateSmartFilter: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      filterId: string;
      params?:
        | {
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
            wrap?: 'repeat' | 'transparent' | 'wrap' | undefined;
            kernel?: number[] | undefined;
            kernelScale?: number | undefined;
            kernelOffset?: number | undefined;
          }
        | undefined;
      enabled?: boolean | undefined;
      opacity?: number | undefined;
    };
    output: ImageDocument;
  };
  updateText: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      text: {
        text: string;
        x: number;
        y: number;
        boxWidth?: number | undefined;
        boxHeight?: number | undefined;
        fontFamily: string;
        fontSize: number;
        color: {
          r: number;
          g: number;
          b: number;
        };
        bold?: boolean | undefined;
        italic?: boolean | undefined;
        align?: 'center' | 'justify' | 'left' | 'right' | undefined;
        lineHeight?: number | undefined;
        letterSpacing?: number | undefined;
        underline?: boolean | undefined;
        strikethrough?: boolean | undefined;
        caps?: 'all' | 'none' | 'small' | 'title' | undefined;
        vertical?: boolean | undefined;
        warp?:
          | {
              style:
                | 'arc'
                | 'arch'
                | 'bulge'
                | 'fish'
                | 'flag'
                | 'none'
                | 'rise'
                | 'squeeze'
                | 'twist'
                | 'wave';
              bend: number;
            }
          | undefined;
        features?: string[] | undefined;
      };
    };
    output: ImageDocument;
  };
}

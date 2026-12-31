/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  AiModelInfo,
  ImageAiProviderStatus,
  ImageDocument,
  NeuralFilterId,
  ProvenanceRecord,
  RawPreset,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart03 {
  aiGenerativeExpand: {
    kind: 'mutation';
    input: {
      id: string;
      prompt: string;
      left?: number | undefined;
      top?: number | undefined;
      right?: number | undefined;
      bottom?: number | undefined;
      seed?: number | undefined;
    };
    output: ImageDocument;
  };
  aiGenerativeFill: {
    kind: 'mutation';
    input: {
      id: string;
      prompt: string;
      seed?: number | undefined;
      variations?: number | undefined;
      referenceLayerId?: string | undefined;
      remove?: boolean | undefined;
    };
    output: ImageDocument;
  };
  aiModels: {
    kind: 'query';
    input: void;
    output: {
      models: AiModelInfo[];
      neuralFilters: {
        id: NeuralFilterId;
        group: 'featured' | 'beta';
      }[];
      provider: ImageAiProviderStatus;
    };
  };
  aiNeuralFilter: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      filter:
        | 'colorize'
        | 'colour-transfer'
        | 'denoise'
        | 'depth-blur'
        | 'depth-haze'
        | 'enhance-detail'
        | 'harmonization'
        | 'jpeg-artifacts'
        | 'landscape-mixer'
        | 'makeup-transfer'
        | 'photo-restoration'
        | 'skin-smoothing'
        | 'smart-portrait'
        | 'style-transfer';
      strength?: number | undefined;
      preset?: string | undefined;
      referenceLayerId?: string | undefined;
      output?: 'current' | 'mask' | 'new-layer' | 'smart-filter' | undefined;
    };
    output: ImageDocument;
  };
  aiProvenance: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      manifest: {
        format: string;
        document: string;
        width: number;
        height: number;
        generatedContent: boolean;
        records: ProvenanceRecord[];
      };
      promptHistory: string[];
    };
  };
  aiProviderGenerate: {
    kind: 'mutation';
    input: {
      id: string;
      prompt: string;
    };
    output: ImageDocument;
  };
  aiRemoveBackground: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  aiSelect: {
    kind: 'mutation';
    input: {
      id: string;
      kind: 'background' | 'landscape' | 'object' | 'people' | 'sky' | 'subject';
      point?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      refine?: number | undefined;
    };
    output: ImageDocument;
  };
  aiSelectVariation: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      index: number;
      rating?: number | undefined;
    };
    output: ImageDocument;
  };
  aiSkyReplace: {
    kind: 'mutation';
    input: {
      id: string;
      preset?: 'blue' | 'dawn' | 'night' | 'storm' | 'sunset' | undefined;
      foregroundLighting?: number | undefined;
      customSkyBase64?: string | undefined;
    };
    output: ImageDocument;
  };
  aiUpscale: {
    kind: 'mutation';
    input: {
      id: string;
      factor?: number | undefined;
      enhance?: boolean | undefined;
    };
    output: ImageDocument;
  };
  focusStack: {
    kind: 'mutation';
    input: {
      id: string;
      layerIds: string[];
      align?: boolean | undefined;
      seamless?: boolean | undefined;
    };
    output: ImageDocument;
  };
  historyJump: {
    kind: 'mutation';
    input: {
      id: string;
      steps: number;
    };
    output: ImageDocument;
  };
  historyState: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      undoDepth: number;
      redoDepth: number;
      undoStates: {
        label: string;
        at: string;
      }[];
      redoStates: {
        label: string;
        at: string;
      }[];
      options: import('@dockflow/lib/image/image-history').HistoryOptions;
      snapshots: {
        id: string;
        name: string;
        kind: 'full' | 'layer' | 'merged';
        createdAt: string;
        width: number;
        height: number;
        layerCount: number;
      }[];
      editLog: {
        at: string;
        action: string;
      }[];
    };
  };
  mergeHdr: {
    kind: 'mutation';
    input: {
      id: string;
      layerIds: string[];
      exposuresEv?: number[] | undefined;
      align?: boolean | undefined;
      alignMaxShift?: number | undefined;
      deghost?: boolean | undefined;
      deghostAmount?: number | undefined;
      deghostRadius?: number | undefined;
      deghostReferenceIndex?: number | undefined;
      exposure?: number | undefined;
      gamma?: number | undefined;
      detail?: number | undefined;
      shadow?: number | undefined;
      highlight?: number | undefined;
      vibrance?: number | undefined;
      saturation?: number | undefined;
      curvePoints?:
        | {
            x: number;
            y: number;
          }[]
        | undefined;
      completeInAcr?: boolean | undefined;
    };
    output: ImageDocument;
  };
  pathToSelection: {
    kind: 'mutation';
    input: {
      id: string;
      pathId: string;
    };
    output: ImageDocument;
  };
  photomerge: {
    kind: 'mutation';
    input: {
      id: string;
      layerIds: string[];
      layout?:
        | 'auto'
        | 'collage'
        | 'cylindrical'
        | 'perspective'
        | 'reposition'
        | 'spherical'
        | undefined;
      direction?: 'horizontal' | 'vertical' | undefined;
      blend?: boolean | undefined;
      vignetteRemoval?: boolean | undefined;
      contentAwareFill?: boolean | undefined;
    };
    output: ImageDocument;
  };
  purgeHistory: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      purged: boolean;
    };
  };
  rawDevelop: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      settings: {
        profile?: 'color' | 'flat' | 'landscape' | 'monochrome' | 'portrait' | 'vivid' | undefined;
        profileAmount?: number | undefined;
        whiteBalance?:
          | 'as-shot'
          | 'auto'
          | 'cloudy'
          | 'custom'
          | 'daylight'
          | 'flash'
          | 'fluorescent'
          | 'shade'
          | 'tungsten'
          | undefined;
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
        curveShadows?: number | undefined;
        curveDarks?: number | undefined;
        curveLights?: number | undefined;
        curveHighlights?: number | undefined;
        curvePoints?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveRed?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveGreen?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveBlue?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        colorMixer?:
          | {
              red?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              orange?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              yellow?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              green?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              aqua?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              blue?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              purple?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              magenta?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
            }
          | undefined;
        grading?:
          | {
              shadows?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              midtones?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              highlights?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              global?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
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
              upright?: 'auto' | 'full' | 'guided' | 'level' | 'off' | 'vertical' | undefined;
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
        pointColor?:
          | {
              hue?: number | undefined;
              range?: number | undefined;
              hueShift?: number | undefined;
              saturationShift?: number | undefined;
              luminanceShift?: number | undefined;
            }
          | undefined;
        healSpots?:
          | {
              x: number;
              y: number;
              radius: number;
              mode?: 'clone' | 'heal' | 'remove' | undefined;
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
      };
      masks?:
        | {
            id?: string | undefined;
            name?: string | undefined;
            kind:
              | 'background'
              | 'brush'
              | 'color-range'
              | 'depth-range'
              | 'linear'
              | 'luminance-range'
              | 'objects'
              | 'people'
              | 'radial'
              | 'sky'
              | 'subject';
            mode?: 'add' | 'intersect' | 'subtract' | undefined;
            invert?: boolean | undefined;
            feather?: number | undefined;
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
            settings: {
              profile?:
                | 'color'
                | 'flat'
                | 'landscape'
                | 'monochrome'
                | 'portrait'
                | 'vivid'
                | undefined;
              profileAmount?: number | undefined;
              whiteBalance?:
                | 'as-shot'
                | 'auto'
                | 'cloudy'
                | 'custom'
                | 'daylight'
                | 'flash'
                | 'fluorescent'
                | 'shade'
                | 'tungsten'
                | undefined;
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
              curveShadows?: number | undefined;
              curveDarks?: number | undefined;
              curveLights?: number | undefined;
              curveHighlights?: number | undefined;
              curvePoints?:
                | {
                    x: number;
                    y: number;
                  }[]
                | undefined;
              curveRed?:
                | {
                    x: number;
                    y: number;
                  }[]
                | undefined;
              curveGreen?:
                | {
                    x: number;
                    y: number;
                  }[]
                | undefined;
              curveBlue?:
                | {
                    x: number;
                    y: number;
                  }[]
                | undefined;
              colorMixer?:
                | {
                    red?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    orange?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    yellow?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    green?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    aqua?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    blue?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    purple?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    magenta?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                  }
                | undefined;
              grading?:
                | {
                    shadows?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    midtones?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    highlights?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
                    global?:
                      | {
                          hue?: number | undefined;
                          saturation?: number | undefined;
                          luminance?: number | undefined;
                        }
                      | undefined;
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
                    upright?: 'auto' | 'full' | 'guided' | 'level' | 'off' | 'vertical' | undefined;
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
              pointColor?:
                | {
                    hue?: number | undefined;
                    range?: number | undefined;
                    hueShift?: number | undefined;
                    saturationShift?: number | undefined;
                    luminanceShift?: number | undefined;
                  }
                | undefined;
              healSpots?:
                | {
                    x: number;
                    y: number;
                    radius: number;
                    mode?: 'clone' | 'heal' | 'remove' | undefined;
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
            };
          }[]
        | undefined;
      asNewLayer?: boolean | undefined;
    };
    output: ImageDocument;
  };
  rawPresets: {
    kind: 'query';
    input: {
      id: string;
    };
    output: RawPreset[];
  };
  rawReset: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
    };
    output: ImageDocument;
  };
  rawSavePreset: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      settings: {
        profile?: 'color' | 'flat' | 'landscape' | 'monochrome' | 'portrait' | 'vivid' | undefined;
        profileAmount?: number | undefined;
        whiteBalance?:
          | 'as-shot'
          | 'auto'
          | 'cloudy'
          | 'custom'
          | 'daylight'
          | 'flash'
          | 'fluorescent'
          | 'shade'
          | 'tungsten'
          | undefined;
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
        curveShadows?: number | undefined;
        curveDarks?: number | undefined;
        curveLights?: number | undefined;
        curveHighlights?: number | undefined;
        curvePoints?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveRed?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveGreen?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        curveBlue?:
          | {
              x: number;
              y: number;
            }[]
          | undefined;
        colorMixer?:
          | {
              red?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              orange?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              yellow?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              green?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              aqua?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              blue?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              purple?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              magenta?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
            }
          | undefined;
        grading?:
          | {
              shadows?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              midtones?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              highlights?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
              global?:
                | {
                    hue?: number | undefined;
                    saturation?: number | undefined;
                    luminance?: number | undefined;
                  }
                | undefined;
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
              upright?: 'auto' | 'full' | 'guided' | 'level' | 'off' | 'vertical' | undefined;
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
        pointColor?:
          | {
              hue?: number | undefined;
              range?: number | undefined;
              hueShift?: number | undefined;
              saturationShift?: number | undefined;
              luminanceShift?: number | undefined;
            }
          | undefined;
        healSpots?:
          | {
              x: number;
              y: number;
              radius: number;
              mode?: 'clone' | 'heal' | 'remove' | undefined;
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
      };
    };
    output: ImageDocument;
  };
  rawSnapshot: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      name: string;
    };
    output: ImageDocument;
  };
  redo: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  selectionToPath: {
    kind: 'mutation';
    input: {
      id: string;
      name?: string | undefined;
    };
    output: ImageDocument;
  };
  setHistoryOptions: {
    kind: 'mutation';
    input: {
      id: string;
      states?: number | undefined;
      autoFirstSnapshot?: boolean | undefined;
      snapshotOnSave?: boolean | undefined;
      nonLinear?: boolean | undefined;
      visibilityUndoable?: boolean | undefined;
    };
    output: ImageDocument;
  };
  stackStatistics: {
    kind: 'mutation';
    input: {
      id: string;
      layerIds: string[];
      mode:
        | 'entropy'
        | 'kurtosis'
        | 'maximum'
        | 'mean'
        | 'median'
        | 'minimum'
        | 'range'
        | 'skewness'
        | 'stddev'
        | 'sum'
        | 'variance';
    };
    output: ImageDocument;
  };
  undo: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
}

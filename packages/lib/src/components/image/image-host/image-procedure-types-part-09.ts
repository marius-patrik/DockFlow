/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  FilterVerification,
  ImageDocument,
  ImportProbeResult,
  RawPanelProbe,
  RawPanelResult,
  ScriptApiProbeResult,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart09 {
  adjustmentDefaults: {
    kind: 'query';
    input: void;
    output: {
      defaults: Record<string, Record<string, unknown>>;
    };
  };
  dialogCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      dialogs: import('@dockflow/lib/image/image-options/part-03').DialogDef[];
      total: number;
      available: number;
    };
  };
  exportPresetFile: {
    kind: 'query';
    input:
      | {
          type?:
            | 'actions'
            | 'artboards'
            | 'brushes'
            | 'camera-raw'
            | 'colour-lookup'
            | 'contours'
            | 'gradients'
            | 'new-documents'
            | 'patterns'
            | 'shapes'
            | 'skies'
            | 'styles'
            | 'swatches'
            | 'tools'
            | 'workspaces'
            | undefined;
        }
      | undefined;
    output: {
      filename: string;
      mime: string;
      content: string;
      count: number;
    };
  };
  filterCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      summary: {
        total: number;
        groups: {
          group: string;
          count: number;
        }[];
      };
      filters: import('@dockflow/lib/image/image-filter-catalogue').FilterCatalogueEntry[];
    };
  };
  imageSizeEstimate: {
    kind: 'query';
    input: {
      width: number;
      height: number;
      channels?: number | undefined;
      bitDepth?: number | undefined;
      layers?: number | undefined;
    };
    output: {
      pixels: number;
      uncompressedBytes: number;
      estimatedPsdBytes: number;
      megapixels: number;
    };
  };
  importCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      sources: import('@dockflow/lib/image/image-import').ImportSource[];
      summary: {
        sources: number;
        available: number;
        status: number;
      };
      illustratorPasteOptions: readonly [
        {
          readonly id: 'smart-object';
          readonly label: 'Smart Object';
          readonly preserves: 'Vector source kept; re-rasterises on transform, Replace Contents works.';
        },
        {
          readonly id: 'pixels';
          readonly label: 'Pixels';
          readonly preserves: 'Rasterised at the chosen dpi; no vector source afterwards.';
        },
        {
          readonly id: 'shape';
          readonly label: 'Shape Layer';
          readonly preserves: 'Path + fill as a shape layer where the payload is a single filled path.';
        },
        {
          readonly id: 'path';
          readonly label: 'Path';
          readonly preserves: 'Work path only; no fill, stroke it or make a selection from it.';
        },
      ];
      scanner: {
        status: 'status';
        wia: string;
        twain: string;
        camera: string;
        alternatives: string[];
      };
    };
  };
  importPresetFile: {
    kind: 'mutation';
    input: {
      content: string;
      mode?: 'append' | 'replace' | undefined;
    };
    output: {
      state: import('@dockflow/lib/image/image-presets/part-03').PresetContentState;
      added: number;
      renamed: string[];
    };
  };
  loadIntoStack: {
    kind: 'mutation';
    input: {
      files: {
        name: string;
        dataBase64: string;
      }[];
      sortByName?: boolean | undefined;
      smart?: boolean | undefined;
      profileAction?: 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
      workingSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
    };
    output: ImageDocument;
  };
  pasteClipboardImage: {
    kind: 'mutation';
    input: {
      id: string;
      dataBase64: string;
      policy?: 'ask' | 'assume-working' | 'convert' | 'discard' | undefined;
      embeddedProfile?: string | null | undefined;
    };
    output: {
      decision: import('@dockflow/lib/image/image-import').ProfileDecision;
      doc: ImageDocument;
    };
  };
  placeImage: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      dataBase64: string;
      linked?: boolean | undefined;
      sourceRef?: string | undefined;
      transform?:
        | {
            scalePercent?: number | undefined;
            width?: number | undefined;
            height?: number | undefined;
            rotation?: number | undefined;
            anchor?:
              | 'bottom'
              | 'bottom-left'
              | 'bottom-right'
              | 'centre'
              | 'left'
              | 'right'
              | 'top'
              | 'top-left'
              | 'top-right'
              | undefined;
            x?: number | undefined;
            y?: number | undefined;
            fit?: boolean | undefined;
          }
        | undefined;
      rasterise?:
        | {
            page?: number | undefined;
            dpi?: number | undefined;
            antiAlias?: boolean | undefined;
            cropBox?: 'art' | 'bleed' | 'crop' | 'media' | 'trim' | undefined;
          }
        | undefined;
      profileAction?: 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
    };
    output: ImageDocument;
  };
  pluginLifecycle: {
    kind: 'mutation';
    input: {
      id: string;
      op: 'disable' | 'enable' | 'install' | 'remove' | 'update';
      manifest?: unknown;
      pluginId?: string | undefined;
    };
    output: {
      doc: ImageDocument;
      log: string[];
      plugins: import('@dockflow/lib/image/image-automation').PluginManifest[];
    };
  };
  presetApplyPlan: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      type: import('@dockflow/lib/image/image-presets').PresetContentType;
      action: string;
      summary: string;
      payload: Record<string, unknown>;
    };
  };
  presetCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
          type?:
            | 'actions'
            | 'artboards'
            | 'brushes'
            | 'camera-raw'
            | 'colour-lookup'
            | 'contours'
            | 'gradients'
            | 'new-documents'
            | 'patterns'
            | 'shapes'
            | 'skies'
            | 'styles'
            | 'swatches'
            | 'tools'
            | 'workspaces'
            | undefined;
        }
      | undefined;
    output: {
      summary: {
        types: {
          type: import('@dockflow/lib/image/image-presets').PresetContentType;
          sets: number;
          items: number;
        }[];
        totalSets: number;
        totalItems: number;
      };
      sets: {
        id: string;
        type:
          | 'actions'
          | 'artboards'
          | 'brushes'
          | 'camera-raw'
          | 'colour-lookup'
          | 'contours'
          | 'gradients'
          | 'new-documents'
          | 'patterns'
          | 'shapes'
          | 'skies'
          | 'styles'
          | 'swatches'
          | 'tools'
          | 'workspaces';
        name: string;
        description: string;
        count: number;
      }[];
      matches: {
        id: string;
        type: import('@dockflow/lib/image/image-presets').PresetContentType;
        name: string;
        group: string;
        tags: string[];
        data: Record<string, unknown>;
        source: 'builtin' | 'user';
        thumbnail: import('@dockflow/lib/image/image-presets/part-03').PresetThumbnail;
      }[];
    };
  };
  presetContentOp: {
    kind: 'mutation';
    input: {
      action:
        | 'add'
        | 'create-group'
        | 'delete'
        | 'delete-group'
        | 'duplicate'
        | 'load-set'
        | 'move'
        | 'rename'
        | 'rename-group'
        | 'reset-type'
        | 'set-thumbnail-size';
      type?:
        | 'actions'
        | 'artboards'
        | 'brushes'
        | 'camera-raw'
        | 'colour-lookup'
        | 'contours'
        | 'gradients'
        | 'new-documents'
        | 'patterns'
        | 'shapes'
        | 'skies'
        | 'styles'
        | 'swatches'
        | 'tools'
        | 'workspaces'
        | undefined;
      id?: string | undefined;
      name?: string | undefined;
      newName?: string | undefined;
      group?: string | undefined;
      index?: number | undefined;
      setId?: string | undefined;
      mode?: 'append' | 'replace' | undefined;
      size?: 'large' | 'list' | 'medium' | 'small' | undefined;
      tags?: string[] | undefined;
      data?: Record<string, unknown> | undefined;
    };
    output: {
      state: import('@dockflow/lib/image/image-presets/part-03').PresetContentState;
    };
  };
  presetContentState: {
    kind: 'query';
    input: void;
    output: {
      state: import('@dockflow/lib/image/image-presets/part-03').PresetContentState;
    };
  };
  presetLibrary: {
    kind: 'query';
    input: void;
    output: {
      library: import('@dockflow/lib/image/image-options/part-04').PresetLibrary;
      types: (
        | 'brushes'
        | 'contours'
        | 'gradients'
        | 'patterns'
        | 'shapes'
        | 'styles'
        | 'swatches'
        | 'tools'
      )[];
    };
  };
  presetManager: {
    kind: 'mutation';
    input: {
      type:
        | 'brushes'
        | 'contours'
        | 'gradients'
        | 'patterns'
        | 'shapes'
        | 'styles'
        | 'swatches'
        | 'tools';
      action: 'append' | 'delete' | 'load' | 'rename' | 'replace' | 'reset';
      items?:
        | {
            name: string;
            data?: Record<string, unknown> | undefined;
          }[]
        | undefined;
      name?: string | undefined;
      newName?: string | undefined;
    };
    output: {
      library: import('@dockflow/lib/image/image-options/part-04').PresetLibrary;
    };
  };
  rawHistogram: {
    kind: 'query';
    input: {
      id: string;
      layerId: string;
    };
    output: {
      bins: number;
      red: number[];
      green: number[];
      blue: number[];
      luminance: number[];
      regions: {
        id: string;
        label: string;
        setting: string;
        from: number;
        to: number;
      }[];
    };
  };
  rawPanelCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      summary: {
        panels: number;
        controls: number;
        available: number;
        status: number;
        lensProfiles: number;
        cropAspects: number;
      };
      panels: import('@dockflow/lib/image/image-raw-panels').RawPanel[];
      probes: Record<string, RawPanelProbe>;
    };
  };
  replacePlacedContents: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      name: string;
      dataBase64: string;
      profileAction?: 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
    };
    output: ImageDocument;
  };
  resetToolOptions: {
    kind: 'mutation';
    input:
      | {
          tool?: string | undefined;
        }
      | undefined;
    output: {
      state: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
      persisted: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
    };
  };
  sampleContent: {
    kind: 'query';
    input: void;
    output: {
      samples: import('@dockflow/lib/image/image-presets/part-03').SampleImage[];
      tutorials: import('@dockflow/lib/image/image-presets/part-04').Tutorial[];
    };
  };
  saveAdjustmentDefaults: {
    kind: 'mutation';
    input: {
      defaults: Record<string, Record<string, unknown>>;
    };
    output: {
      defaults: Record<string, Record<string, unknown>>;
    };
  };
  saveToolOptions: {
    kind: 'mutation';
    input: {
      state: Record<string, Record<string, unknown>>;
    };
    output: {
      state: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
      persisted: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
    };
  };
  scriptApiCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      areas: import('@dockflow/lib/image/image-scripting').ScriptApiArea[];
      summary: {
        apiVersion: string;
        areas: number;
        members: number;
        available: number;
        status: number;
        permissions: (
          | 'automation'
          | 'document.read'
          | 'document.write'
          | 'export'
          | 'panel'
          | 'selection.write'
        )[];
      };
    };
  };
  toolBehaviour: {
    kind: 'query';
    input: {
      canvas: {
        width: number;
        height: number;
      };
      cropPreset?: string | undefined;
      selectionOperation?: 'add' | 'intersect' | 'new' | 'subtract' | undefined;
      currentMask?: number[] | undefined;
      nextMask?: number[] | undefined;
      straightenFrom?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      straightenTo?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      brush?: Record<string, unknown> | undefined;
      pressure?: number | undefined;
      strokePoints?:
        | {
            x: number;
            y: number;
          }[]
        | undefined;
      smoothing?: number | undefined;
      symmetry?: string | undefined;
      rects?:
        | {
            x: number;
            y: number;
            width: number;
            height: number;
          }[]
        | undefined;
      align?: string | undefined;
      distribute?: string | undefined;
      zoomMode?: string | undefined;
      viewport?:
        | {
            width: number;
            height: number;
          }
        | undefined;
      resolutionPpi?: number | undefined;
      sliceStart?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      sliceOptions?: Record<string, unknown> | undefined;
    };
    output: {
      cropRect?: import('@dockflow/lib/image/image-options/part-03').Rect | undefined;
      selectionMask?: number[] | undefined;
      straightenAngle?: number | undefined;
      brush:
        | {
            size: number;
            opacity: number;
          }
        | undefined;
      smoothedStroke:
        | {
            x: number;
            y: number;
          }[]
        | undefined;
      symmetryPoints:
        | {
            x: number;
            y: number;
          }[]
        | undefined;
      aligned?: import('@dockflow/lib/image/image-options/part-03').Rect[] | undefined;
      distributed?: import('@dockflow/lib/image/image-options/part-03').Rect[] | undefined;
      zoomScale?: number | undefined;
      sliceRect?: import('@dockflow/lib/image/image-options/part-03').Rect | undefined;
    };
  };
  toolInventory: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      summary: {
        tools: number;
        groups: number;
        bySurface: {
          canvas: number;
          section: number;
          status: number;
        };
        withProcedures: number;
      };
      tools: import('@dockflow/lib/image/image-tools/part-01').ToolInventoryEntry[];
    };
  };
  toolOptionsState: {
    kind: 'query';
    input: void;
    output: {
      state: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
      changed: import('@dockflow/lib/image/image-options/part-03').ToolOptionsState;
    };
  };
  verificationCatalogue: {
    kind: 'query';
    input: void;
    output: {
      sections: {
        id: string;
        label: string;
        cases: number;
      }[];
      exportMatrix: import('@dockflow/lib/image/image-verification').ExportMatrixRow[];
      panelMatrix: import('@dockflow/lib/image/image-verification').PanelMatrixRow[];
      sizeTiers: import('@dockflow/lib/image/image-verification').SizeTier[];
    };
  };
  verifyFilters: {
    kind: 'query';
    input:
      | {
          group?: string | undefined;
        }
      | undefined;
    output: {
      total: number;
      passed: number;
      failed: number;
      groups: {
        group: string;
        passed: number;
        failed: number;
        results: FilterVerification[];
      }[];
    };
  };
  verifyImport: {
    kind: 'query';
    input: void;
    output: {
      passed: number;
      total: number;
      failed: number;
      results: ImportProbeResult[];
    };
  };
  verifyRawPanels: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      failed: number;
      results: RawPanelResult[];
    };
  };
  verifyScriptApi: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      failed: number;
      results: ScriptApiProbeResult[];
    };
  };
  verifyTools: {
    kind: 'query';
    input: void;
    output: {
      summary: {
        tools: number;
        groups: number;
        bySurface: {
          canvas: number;
          section: number;
          status: number;
        };
        withProcedures: number;
      };
      passed: number;
      failed: number;
      groups: {
        group: string;
        tools: number;
        passed: number;
      }[];
      results: import('@dockflow/lib/image/image-tools/part-01').ToolProbeResult[];
    };
  };
}

/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  ExportBatchResult,
  ExportFileResult,
  GeneratorDocumentState,
  ImageDocument,
  ImageFiltersVerifyProbeResult,
  ImageHistoryVerifyProbeResult,
  MatrixResult,
  PreviewFilter,
  PreviewRetouchTool,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart11 {
  exportArtboards: {
    kind: 'mutation';
    input: {
      id: string;
      settings?:
        | {
            format?: 'gif' | 'jpeg' | 'png' | 'svg' | undefined;
            scale?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
            transparency?: boolean | undefined;
            matte?: string | undefined;
            metadata?: 'all' | 'contact' | 'copyright' | 'none' | undefined;
            colourSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
            embedProfile?: boolean | undefined;
            trim?: boolean | undefined;
            prefix?: string | undefined;
          }
        | undefined;
      folder?: string | undefined;
      toPdf?: boolean | undefined;
      queue?: boolean | undefined;
    };
    output:
      | ExportBatchResult
      | {
          job: import('@dockflow/lib/image/image-engine').EngineJob;
          planned: string[];
        }
      | {
          name: string;
          bytes: number;
          pages: number;
          base64: string;
        };
  };
  exportAs: {
    kind: 'mutation';
    input: {
      id: string;
      settings?:
        | {
            format?: 'gif' | 'jpeg' | 'png' | 'svg' | undefined;
            scale?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
            transparency?: boolean | undefined;
            matte?: string | undefined;
            metadata?: 'all' | 'contact' | 'copyright' | 'none' | undefined;
            colourSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
            embedProfile?: boolean | undefined;
            trim?: boolean | undefined;
            prefix?: string | undefined;
          }
        | undefined;
      layerId?: string | undefined;
      artboardId?: string | undefined;
    };
    output: {
      name: string;
      format: string;
      width: number;
      height: number;
      bytes: number;
      settings: import('@dockflow/lib/image/image-generators').ExportSettings;
      base64: string;
    };
  };
  exportColourLookup: {
    kind: 'mutation';
    input: {
      id: string;
      format?: '3dl' | 'cube' | 'icc' | 'look' | undefined;
      size?: number | undefined;
    };
    output: {
      name: string;
      format: import('@dockflow/lib/image/image-export-extras').LutFormat;
      size: number;
      entries: number;
      adjustments: string[];
      warnings: string[];
      base64: string;
      bytes: number;
    };
  };
  exportExtrasCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      summary: {
        cases: number;
        handled: number;
        partial: number;
      };
      cases: import('@dockflow/lib/image/image-export-extras').ExportExtrasCase[];
      lutFormats: {
        format: import('@dockflow/lib/image/image-export-extras').LutFormat;
        supported: boolean;
        note: string;
      }[];
    };
  };
  exportLayerComps: {
    kind: 'mutation';
    input: {
      id: string;
      settings?:
        | {
            format?: 'gif' | 'jpeg' | 'png' | 'svg' | undefined;
            scale?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
            transparency?: boolean | undefined;
            matte?: string | undefined;
            metadata?: 'all' | 'contact' | 'copyright' | 'none' | undefined;
            colourSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
            embedProfile?: boolean | undefined;
            trim?: boolean | undefined;
            prefix?: string | undefined;
          }
        | undefined;
      folder?: string | undefined;
      toPdf?: boolean | undefined;
      queue?: boolean | undefined;
    };
    output:
      | ExportBatchResult
      | {
          job: import('@dockflow/lib/image/image-engine').EngineJob;
          planned: string[];
        }
      | {
          name: string;
          bytes: number;
          pages: number;
          base64: string;
        };
  };
  exportLayersToFiles: {
    kind: 'mutation';
    input: {
      id: string;
      settings?:
        | {
            format?: 'gif' | 'jpeg' | 'png' | 'svg' | undefined;
            scale?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
            transparency?: boolean | undefined;
            matte?: string | undefined;
            metadata?: 'all' | 'contact' | 'copyright' | 'none' | undefined;
            colourSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
            embedProfile?: boolean | undefined;
            trim?: boolean | undefined;
            prefix?: string | undefined;
          }
        | undefined;
      folder?: string | undefined;
      includeHidden?: boolean | undefined;
      queue?: boolean | undefined;
    };
    output:
      | ExportBatchResult
      | {
          job: import('@dockflow/lib/image/image-engine').EngineJob;
          planned: string[];
        };
  };
  exportPaths: {
    kind: 'mutation';
    input: {
      id: string;
      format?: 'ai' | 'eps' | undefined;
    };
    output: {
      name: string;
      format: 'ai' | 'eps';
      paths: {
        name: string;
        points: number;
        closed: boolean;
      }[];
      base64: string;
      bytes: number;
    };
  };
  filtersCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
      cases: import('@dockflow/lib/image/image-filters').FiltersCase[];
    };
  };
  filtersPreview: {
    kind: 'query';
    input: {
      id: string;
      filter:
        | 'add-noise'
        | 'clouds'
        | 'emboss'
        | 'find-edges'
        | 'gaussian-blur'
        | 'mosaic'
        | 'motion-blur'
        | 'sharpen'
        | 'solarize'
        | 'twirl';
      amount: number;
    };
    output: {
      changedPixels: number;
      meanDelta: number;
      filter: PreviewFilter;
      amount: number;
      width: number;
      height: number;
      previewPngBase64: string;
    };
  };
  filtersReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      layerKinds: Record<string, number>;
      colourMode: import('@dockflow/lib/image/image-filters/filter-maths/part-02').ColourMode;
      bitDepth: 8 | 16 | 32;
      availability: {
        available: boolean;
        reasons: Record<string, string>;
      };
      catalogueFilters: number;
      galleryFilters: number;
    };
  };
  generatorCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-generators').GeneratorCase[];
      summary: {
        cases: number;
        handled: number;
        partial: number;
      };
      quickExport: import('@dockflow/lib/image/image-generators').ExportSettings & {
        location: 'assets-folder' | 'document-folder' | 'custom';
      };
      hooks: import('@dockflow/lib/image/image-generators').GeneratorHook[];
    };
  };
  generatorPlan: {
    kind: 'query';
    input: {
      id: string;
      includeHidden?: boolean | undefined;
    };
    output: {
      assets: import('@dockflow/lib/image/image-generators').PlannedAsset[];
      diagnostics: import('@dockflow/lib/image/image-generators').GeneratorDiagnostic[];
      generatorLayers: number;
      state: GeneratorDocumentState & {
        folderName: string;
      };
    };
  };
  historyCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      cases: import('@dockflow/lib/image/image-history/catalogue').HistoryCase[];
      summary: {
        total: number;
        handled: number;
        partial: number;
        groups: string[];
      };
    };
  };
  historyPreview: {
    kind: 'query';
    input: {
      id: string;
      steps: number;
      nonLinear: boolean;
    };
    output: {
      steps: number;
      moved: number;
      nonLinear: boolean;
      pastStates: number;
      futureStates: number;
      presentLabel: string;
      presentValue: number;
      stateLabels: string[];
      currentIndex: number;
      width: number;
      height: number;
      previewPngBase64: string;
    };
  };
  historyReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      width: number;
      height: number;
      layers: number;
      options: import('@dockflow/lib/image/image-analysis').HistoryOptions;
      snapshots: number;
      snapshotKinds: Record<string, number>;
      editLogEntries: number;
      lastEdit: string | null;
      estimatedStateBytes: number;
      cappedHistoryBytes: number;
    };
  };
  openSample: {
    kind: 'mutation';
    input: {
      sampleId: string;
    };
    output: ImageDocument;
  };
  packageDocument: {
    kind: 'mutation';
    input: {
      id: string;
      folder?: string | undefined;
    };
    output: {
      folder: string;
      assets: import('@dockflow/lib/image/image-export-extras').PackageAsset[];
      fonts: import('@dockflow/lib/image/image-export-extras').PackageFont[];
      warnings: string[];
      collected: {
        packageName: string;
        bytes: number;
        status: string;
      }[];
      errors: {
        path: string;
        error: string;
      }[];
      files: string[];
    };
  };
  quickExport: {
    kind: 'mutation';
    input: {
      id: string;
      settings?:
        | {
            format?: 'gif' | 'jpeg' | 'png' | 'svg' | undefined;
            scale?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
            transparency?: boolean | undefined;
            matte?: string | undefined;
            metadata?: 'all' | 'contact' | 'copyright' | 'none' | undefined;
            colourSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
            embedProfile?: boolean | undefined;
            trim?: boolean | undefined;
            prefix?: string | undefined;
          }
        | undefined;
      location?: 'assets-folder' | 'custom' | 'document-folder' | undefined;
      folder?: string | undefined;
    };
    output: {
      files: ExportFileResult[];
      errors: {
        path: string;
        error: string;
      }[];
      folder: string;
      settings: {
        scale: number;
        suffix: string;
        quality: number;
        transparency: boolean;
        matte: string;
        metadata: import('@dockflow/lib/image/image-generators').MetadataPolicyName;
        colourSpace: import('@dockflow/lib/image/image-generators').ColourSpaceName;
        embedProfile: boolean;
        trim: boolean;
        prefix: string;
        format: 'jpeg' | 'png';
        location: 'assets-folder' | 'custom' | 'document-folder';
      };
    };
  };
  retouchPreview: {
    kind: 'query';
    input: {
      id: string;
      tool: 'burn' | 'clone' | 'dodge' | 'dust' | 'sponge' | 'spot-heal';
      amount: number;
    };
    output: {
      tool: PreviewRetouchTool;
      amount: number;
      width: number;
      height: number;
      meanBefore: number;
      meanAfter: number;
      previewPngBase64: string;
    };
  };
  runGenerators: {
    kind: 'mutation';
    input: {
      id: string;
      folder?: string | undefined;
      includeHidden?: boolean | undefined;
      queue?: boolean | undefined;
    };
    output:
      | {
          job: import('@dockflow/lib/image/image-engine').EngineJob;
          planned: string[];
          diagnostics: import('@dockflow/lib/image/image-generators').GeneratorDiagnostic[];
          stale: string[];
          errors: {
            path: string;
            error: string;
          }[];
          enabled: boolean;
        }
      | {
          files: ExportFileResult[];
          folder: string;
          errors: {
            path: string;
            error: string;
          }[];
          diagnostics: import('@dockflow/lib/image/image-generators').GeneratorDiagnostic[];
          stale: string[];
          enabled: boolean;
        };
  };
  setGeneratorsEnabled: {
    kind: 'mutation';
    input: {
      id: string;
      enabled: boolean;
      folder?: string | undefined;
    };
    output: {
      state: GeneratorDocumentState & {
        folderName: string;
      };
      run:
        | {
            job: import('@dockflow/lib/image/image-engine').EngineJob;
            planned: string[];
            diagnostics: import('@dockflow/lib/image/image-generators').GeneratorDiagnostic[];
            stale: string[];
            errors: {
              path: string;
              error: string;
            }[];
            enabled: boolean;
          }
        | {
            files: ExportFileResult[];
            folder: string;
            errors: {
              path: string;
              error: string;
            }[];
            diagnostics: import('@dockflow/lib/image/image-generators').GeneratorDiagnostic[];
            stale: string[];
            enabled: boolean;
          }
        | null;
    };
  };
  verifyFiltersCases: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImageFiltersVerifyProbeResult[];
    };
  };
  verifyHistory: {
    kind: 'query';
    input: void;
    output: {
      total: number;
      passed: number;
      results: ImageHistoryVerifyProbeResult[];
    };
  };
  verifyMatrices: {
    kind: 'query';
    input:
      | {
          section?: 'adjustments' | 'blend' | 'export' | 'panels' | 'sizes' | undefined;
        }
      | undefined;
    output: {
      sections: {
        section: string;
        passed: number;
        failed: number;
        statusOnly: number;
        results: MatrixResult[];
      }[];
    };
  };
}

/** Vector server procedure input/output types (issue #319):
 * projected from the server illustrator router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
export interface VectorProcedureTypesPart04 {
  batchExportDataSets: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      format?: 'svg' | undefined;
    };
    output: {
      filename: string;
      base64: string;
      report: {
        dataSet: string;
        file: string;
      }[];
    };
  };
  compoundShape: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      action: 'change-op' | 'create' | 'expand' | 'release';
      op?: 'exclude' | 'intersect' | 'minusBack' | 'minusFront' | 'unite' | undefined;
      options?:
        | {
            precision?: number | undefined;
            removeRedundantPoints?: boolean | undefined;
            divideRemoveUnpainted?: boolean | undefined;
            outlineRemoveUnpainted?: boolean | undefined;
          }
        | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
    };
  };
  deleteUnusedSwatches: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  exportAssets: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      assetIds?: string[] | undefined;
      template?: string | undefined;
    };
    output: {
      filename: string;
      base64: string;
      files: {
        filename: string;
        bytes: number;
        width: number;
        height: number;
      }[];
      history: import('../../functions/illustrator/model/part-02').ExportHistoryEntry;
      document: {
        version: 2;
        name: string;
        colorMode: 'rgb' | 'cmyk';
        bleed: {
          top: number;
          right: number;
          bottom: number;
          left: number;
        };
        metadata: import('../../functions/illustrator/model/part-02').DocumentMetadata;
        artboards: import('../../functions/illustrator/model/part-02').Artboard[];
        activeArtboardId: string;
        artboardPresets: import('../../functions/illustrator/model/part-02').ArtboardPreset[];
        layers: import('../../functions/illustrator/model/part-02').LayerDef[];
        activeLayerId: string;
        layerComps: import('../../functions/illustrator/model/part-02').LayerComp[];
        pasteRemembersLayers: boolean;
        nodes: import('../../functions/illustrator/model').VectorNode[];
        swatches: import('../../functions/illustrator/model/part-01').Swatch[];
        colorGroups?: import('../../functions/illustrator/model/part-01').ColorGroup[] | undefined;
        persistentSwatchLibraries?: string[] | undefined;
        graphicStyles: import('../../functions/illustrator/model/part-01').GraphicStyle[];
        defaultAppearance?:
          | import('../../functions/illustrator/model/part-01').Appearance
          | undefined;
        characterStyles: import('../../functions/illustrator/model/part-01').CharacterStyle[];
        paragraphStyles: import('../../functions/illustrator/model/part-01').ParagraphStyle[];
        brushes: import('../../functions/illustrator/model/part-02').BrushDef[];
        symbols: import('../../functions/illustrator/model/part-02').SymbolDef[];
        widthProfiles: {
          id: string;
          name: string;
          points: import('../../functions/illustrator/model/part-01').WidthPoint[];
        }[];
        rasterEffectsResolution: number;
        transparencyGrid: {
          show: boolean;
          size: number;
          light: string;
          dark: string;
        };
        recentColors: string[];
        variables: import('../../functions/illustrator/model/part-02').VariableDef[];
        dataSets: import('../../functions/illustrator/model/part-02').DataSet[];
        actions: import('../../functions/illustrator/model/part-02').ActionDef[];
        graphs: import('../../functions/illustrator/model/part-02').GraphSpec[];
        dimensions: import('../../functions/illustrator/model/part-02').DimensionSpec[];
        perspective: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
        perspectivePresets?:
          | {
              id: string;
              name: string;
              grid: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
            }[]
          | undefined;
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
        assets: import('../../functions/illustrator/model/part-02').ExportAsset[];
        viewPrefs: {
          rulers: boolean;
          rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
          rulerOrigin: import('../../functions/illustrator/model/part-01').Vec;
          grid: boolean;
          gridSpacing: number;
          gridSubdivisions: number;
          snapToGrid: boolean;
          snapToPixel: boolean;
          guidesLocked: boolean;
          guideColor: string;
          trimView: boolean;
          outlinePreview: boolean;
          showArtboardNames: boolean;
          globalRulers: boolean;
          viewRotation: number;
          selectionTolerance: number;
          objectSelectionByPathOnly: boolean;
          highlightAnchorsOnHover: boolean;
          scaleStrokesAndEffects: boolean;
          usePreviewBounds: boolean;
          gridColor: string;
          gridInFront: boolean;
          guideStyle: 'solid' | 'dashed';
          pixelPreview: boolean;
          alignNewObjectsToPixelGrid: boolean;
          presentationMode: boolean;
          previewMode: 'gpu' | 'cpu' | 'outline';
          animatedZoom: boolean;
          scrubbyZoom: boolean;
        };
        exportHistory: import('../../functions/illustrator/model/part-02').ExportHistoryEntry[];
      };
    };
  };
  exportIcons: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      preset?: 'app-icon' | 'favicon' | 'pwa' | undefined;
      artboardId?: string | undefined;
      assetId?: string | undefined;
    };
    output: {
      filename: string;
      base64: string;
      files: {
        filename: string;
        bytes: number;
        width: number;
        height: number;
      }[];
      history: import('../../functions/illustrator/model/part-02').ExportHistoryEntry;
      document: {
        version: 2;
        name: string;
        colorMode: 'rgb' | 'cmyk';
        bleed: {
          top: number;
          right: number;
          bottom: number;
          left: number;
        };
        metadata: import('../../functions/illustrator/model/part-02').DocumentMetadata;
        artboards: import('../../functions/illustrator/model/part-02').Artboard[];
        activeArtboardId: string;
        artboardPresets: import('../../functions/illustrator/model/part-02').ArtboardPreset[];
        layers: import('../../functions/illustrator/model/part-02').LayerDef[];
        activeLayerId: string;
        layerComps: import('../../functions/illustrator/model/part-02').LayerComp[];
        pasteRemembersLayers: boolean;
        nodes: import('../../functions/illustrator/model').VectorNode[];
        swatches: import('../../functions/illustrator/model/part-01').Swatch[];
        colorGroups?: import('../../functions/illustrator/model/part-01').ColorGroup[] | undefined;
        persistentSwatchLibraries?: string[] | undefined;
        graphicStyles: import('../../functions/illustrator/model/part-01').GraphicStyle[];
        defaultAppearance?:
          | import('../../functions/illustrator/model/part-01').Appearance
          | undefined;
        characterStyles: import('../../functions/illustrator/model/part-01').CharacterStyle[];
        paragraphStyles: import('../../functions/illustrator/model/part-01').ParagraphStyle[];
        brushes: import('../../functions/illustrator/model/part-02').BrushDef[];
        symbols: import('../../functions/illustrator/model/part-02').SymbolDef[];
        widthProfiles: {
          id: string;
          name: string;
          points: import('../../functions/illustrator/model/part-01').WidthPoint[];
        }[];
        rasterEffectsResolution: number;
        transparencyGrid: {
          show: boolean;
          size: number;
          light: string;
          dark: string;
        };
        recentColors: string[];
        variables: import('../../functions/illustrator/model/part-02').VariableDef[];
        dataSets: import('../../functions/illustrator/model/part-02').DataSet[];
        actions: import('../../functions/illustrator/model/part-02').ActionDef[];
        graphs: import('../../functions/illustrator/model/part-02').GraphSpec[];
        dimensions: import('../../functions/illustrator/model/part-02').DimensionSpec[];
        perspective: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
        perspectivePresets?:
          | {
              id: string;
              name: string;
              grid: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
            }[]
          | undefined;
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
        assets: import('../../functions/illustrator/model/part-02').ExportAsset[];
        viewPrefs: {
          rulers: boolean;
          rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
          rulerOrigin: import('../../functions/illustrator/model/part-01').Vec;
          grid: boolean;
          gridSpacing: number;
          gridSubdivisions: number;
          snapToGrid: boolean;
          snapToPixel: boolean;
          guidesLocked: boolean;
          guideColor: string;
          trimView: boolean;
          outlinePreview: boolean;
          showArtboardNames: boolean;
          globalRulers: boolean;
          viewRotation: number;
          selectionTolerance: number;
          objectSelectionByPathOnly: boolean;
          highlightAnchorsOnHover: boolean;
          scaleStrokesAndEffects: boolean;
          usePreviewBounds: boolean;
          gridColor: string;
          gridInFront: boolean;
          guideStyle: 'solid' | 'dashed';
          pixelPreview: boolean;
          alignNewObjectsToPixelGrid: boolean;
          presentationMode: boolean;
          previewMode: 'gpu' | 'cpu' | 'outline';
          animatedZoom: boolean;
          scrubbyZoom: boolean;
        };
        exportHistory: import('../../functions/illustrator/model/part-02').ExportHistoryEntry[];
      };
    };
  };
  exportSvg: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      svg: string;
    };
  };
  importWorkspaceFile: {
    kind: 'mutation';
    input: {
      path: string;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      report: {
        format: string;
        objects: number;
        conversions: string[];
      };
    };
  };
  importFile: {
    kind: 'mutation';
    input: {
      base64: string;
      filename?: string | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      report: {
        format: string;
        objects: number;
        conversions: string[];
      };
    };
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
        id: number;
        name: string;
        document: import('../../functions/illustrator/model/part-02').VectorDocument;
        createdAt: string;
        updatedAt: string;
      }[];
      nextCursor: string | null;
    };
  };
  livePaintPaintEdge: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
      point?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      edgeId?: string | undefined;
      tolerance?: number | undefined;
      stroke?:
        | {
            type: 'none';
          }
        | {
            type: 'solid';
            color: string;
            swatchId?: string | undefined;
            tint?: number | undefined;
          }
        | {
            type: 'gradient';
            gradientType: 'linear' | 'radial';
            angle: number;
            aspectRatio: number;
            stops: {
              offset: number;
              color: string;
              opacity: number;
              swatchId?: string | undefined;
            }[];
          }
        | {
            type: 'pattern';
            motif: 'checker' | 'crosshatch' | 'dots' | 'grid' | 'stripes';
            foreground: string;
            background: string | null;
            scale: number;
            rotation: number;
            offsetX: number;
            offsetY: number;
          }
        | null
        | undefined;
      weight?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      edgeId: string | null;
    };
  };
  offset: {
    kind: 'mutation';
    input: {
      rings: [number, number][][];
      delta: number;
      join?: 'bevel' | 'miter' | 'round' | undefined;
      miterLimit?: number | undefined;
    };
    output: {
      rings: import('../../functions/illustrator/pathfinder').Ring[];
      subpaths: import('../../functions/illustrator/model').Subpath[];
    };
  };
  pathGuides: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids?: string[] | undefined;
      action: 'make' | 'release';
    };
    output: {
      document: {
        version: 2;
        name: string;
        colorMode: 'rgb' | 'cmyk';
        bleed: {
          top: number;
          right: number;
          bottom: number;
          left: number;
        };
        metadata: import('../../functions/illustrator/model/part-02').DocumentMetadata;
        artboards: import('../../functions/illustrator/model/part-02').Artboard[];
        activeArtboardId: string;
        artboardPresets: import('../../functions/illustrator/model/part-02').ArtboardPreset[];
        layers: import('../../functions/illustrator/model/part-02').LayerDef[];
        activeLayerId: string;
        layerComps: import('../../functions/illustrator/model/part-02').LayerComp[];
        pasteRemembersLayers: boolean;
        nodes: import('../../functions/illustrator/model').VectorNode[];
        swatches: import('../../functions/illustrator/model/part-01').Swatch[];
        colorGroups?: import('../../functions/illustrator/model/part-01').ColorGroup[] | undefined;
        persistentSwatchLibraries?: string[] | undefined;
        graphicStyles: import('../../functions/illustrator/model/part-01').GraphicStyle[];
        defaultAppearance?:
          | import('../../functions/illustrator/model/part-01').Appearance
          | undefined;
        characterStyles: import('../../functions/illustrator/model/part-01').CharacterStyle[];
        paragraphStyles: import('../../functions/illustrator/model/part-01').ParagraphStyle[];
        brushes: import('../../functions/illustrator/model/part-02').BrushDef[];
        symbols: import('../../functions/illustrator/model/part-02').SymbolDef[];
        widthProfiles: {
          id: string;
          name: string;
          points: import('../../functions/illustrator/model/part-01').WidthPoint[];
        }[];
        rasterEffectsResolution: number;
        transparencyGrid: {
          show: boolean;
          size: number;
          light: string;
          dark: string;
        };
        recentColors: string[];
        variables: import('../../functions/illustrator/model/part-02').VariableDef[];
        dataSets: import('../../functions/illustrator/model/part-02').DataSet[];
        actions: import('../../functions/illustrator/model/part-02').ActionDef[];
        graphs: import('../../functions/illustrator/model/part-02').GraphSpec[];
        dimensions: import('../../functions/illustrator/model/part-02').DimensionSpec[];
        perspective: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
        perspectivePresets?:
          | {
              id: string;
              name: string;
              grid: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
            }[]
          | undefined;
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
        assets: import('../../functions/illustrator/model/part-02').ExportAsset[];
        exportHistory: import('../../functions/illustrator/model/part-02').ExportHistoryEntry[];
        viewPrefs: {
          rulers: boolean;
          rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
          rulerOrigin: import('../../functions/illustrator/model/part-01').Vec;
          grid: boolean;
          gridSpacing: number;
          gridSubdivisions: number;
          snapToGrid: boolean;
          snapToPixel: boolean;
          guidesLocked: boolean;
          guideColor: string;
          trimView: boolean;
          outlinePreview: boolean;
          showArtboardNames: boolean;
          globalRulers: boolean;
          viewRotation: number;
          selectionTolerance: number;
          objectSelectionByPathOnly: boolean;
          highlightAnchorsOnHover: boolean;
          scaleStrokesAndEffects: boolean;
          usePreviewBounds: boolean;
          gridColor: string;
          gridInFront: boolean;
          guideStyle: 'solid' | 'dashed';
          pixelPreview: boolean;
          alignNewObjectsToPixelGrid: boolean;
          presentationMode: boolean;
          previewMode: 'gpu' | 'cpu' | 'outline';
          animatedZoom: boolean;
          scrubbyZoom: boolean;
        };
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
      };
      nodeIds: string[];
      guideCount: number;
    };
  };
  reExport: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      historyId: string;
    };
    output: {
      filename: string;
      base64: string;
      files: {
        filename: string;
        bytes: number;
        width: number;
        height: number;
      }[];
      history: import('../../functions/illustrator/model/part-02').ExportHistoryEntry;
      document: {
        version: 2;
        name: string;
        colorMode: 'rgb' | 'cmyk';
        bleed: {
          top: number;
          right: number;
          bottom: number;
          left: number;
        };
        metadata: import('../../functions/illustrator/model/part-02').DocumentMetadata;
        artboards: import('../../functions/illustrator/model/part-02').Artboard[];
        activeArtboardId: string;
        artboardPresets: import('../../functions/illustrator/model/part-02').ArtboardPreset[];
        layers: import('../../functions/illustrator/model/part-02').LayerDef[];
        activeLayerId: string;
        layerComps: import('../../functions/illustrator/model/part-02').LayerComp[];
        pasteRemembersLayers: boolean;
        nodes: import('../../functions/illustrator/model').VectorNode[];
        swatches: import('../../functions/illustrator/model/part-01').Swatch[];
        colorGroups?: import('../../functions/illustrator/model/part-01').ColorGroup[] | undefined;
        persistentSwatchLibraries?: string[] | undefined;
        graphicStyles: import('../../functions/illustrator/model/part-01').GraphicStyle[];
        defaultAppearance?:
          | import('../../functions/illustrator/model/part-01').Appearance
          | undefined;
        characterStyles: import('../../functions/illustrator/model/part-01').CharacterStyle[];
        paragraphStyles: import('../../functions/illustrator/model/part-01').ParagraphStyle[];
        brushes: import('../../functions/illustrator/model/part-02').BrushDef[];
        symbols: import('../../functions/illustrator/model/part-02').SymbolDef[];
        widthProfiles: {
          id: string;
          name: string;
          points: import('../../functions/illustrator/model/part-01').WidthPoint[];
        }[];
        rasterEffectsResolution: number;
        transparencyGrid: {
          show: boolean;
          size: number;
          light: string;
          dark: string;
        };
        recentColors: string[];
        variables: import('../../functions/illustrator/model/part-02').VariableDef[];
        dataSets: import('../../functions/illustrator/model/part-02').DataSet[];
        actions: import('../../functions/illustrator/model/part-02').ActionDef[];
        graphs: import('../../functions/illustrator/model/part-02').GraphSpec[];
        dimensions: import('../../functions/illustrator/model/part-02').DimensionSpec[];
        perspective: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
        perspectivePresets?:
          | {
              id: string;
              name: string;
              grid: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
            }[]
          | undefined;
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
        assets: import('../../functions/illustrator/model/part-02').ExportAsset[];
        viewPrefs: {
          rulers: boolean;
          rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
          rulerOrigin: import('../../functions/illustrator/model/part-01').Vec;
          grid: boolean;
          gridSpacing: number;
          gridSubdivisions: number;
          snapToGrid: boolean;
          snapToPixel: boolean;
          guidesLocked: boolean;
          guideColor: string;
          trimView: boolean;
          outlinePreview: boolean;
          showArtboardNames: boolean;
          globalRulers: boolean;
          viewRotation: number;
          selectionTolerance: number;
          objectSelectionByPathOnly: boolean;
          highlightAnchorsOnHover: boolean;
          scaleStrokesAndEffects: boolean;
          usePreviewBounds: boolean;
          gridColor: string;
          gridInFront: boolean;
          guideStyle: 'solid' | 'dashed';
          pixelPreview: boolean;
          alignNewObjectsToPixelGrid: boolean;
          presentationMode: boolean;
          previewMode: 'gpu' | 'cpu' | 'outline';
          animatedZoom: boolean;
          scrubbyZoom: boolean;
        };
        exportHistory: import('../../functions/illustrator/model/part-02').ExportHistoryEntry[];
      };
    };
  };
  shapeBuilder: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      gesture: {
        x: number;
        y: number;
      }[];
      mode?: 'delete' | 'merge' | undefined;
      fill?:
        | {
            type: 'none';
          }
        | {
            type: 'solid';
            color: string;
            swatchId?: string | undefined;
            tint?: number | undefined;
          }
        | {
            type: 'gradient';
            gradientType: 'linear' | 'radial';
            angle: number;
            aspectRatio: number;
            stops: {
              offset: number;
              color: string;
              opacity: number;
              swatchId?: string | undefined;
            }[];
          }
        | {
            type: 'pattern';
            motif: 'checker' | 'crosshatch' | 'dots' | 'grid' | 'stripes';
            foreground: string;
            background: string | null;
            scale: number;
            rotation: number;
            offsetX: number;
            offsetY: number;
          }
        | null
        | undefined;
      gap?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
      mergedFaces: number;
    };
  };
  simplifyPath: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      options?:
        | {
            curvePrecision?: number | undefined;
            angleThreshold?: number | undefined;
            straightLines?: boolean | undefined;
            auto?: boolean | undefined;
          }
        | undefined;
      previewOnly?: boolean | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
      originalPoints: number;
      simplifiedPoints: number;
      precision: number;
    };
  };
  trimMarks: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids?: string[] | undefined;
      around?: 'artboard' | 'selection' | undefined;
      options?:
        | {
            offset?: number | undefined;
            length?: number | undefined;
          }
        | undefined;
    };
    output: {
      document: {
        version: 2;
        name: string;
        colorMode: 'rgb' | 'cmyk';
        bleed: {
          top: number;
          right: number;
          bottom: number;
          left: number;
        };
        metadata: import('../../functions/illustrator/model/part-02').DocumentMetadata;
        artboards: import('../../functions/illustrator/model/part-02').Artboard[];
        activeArtboardId: string;
        artboardPresets: import('../../functions/illustrator/model/part-02').ArtboardPreset[];
        layers: import('../../functions/illustrator/model/part-02').LayerDef[];
        activeLayerId: string;
        layerComps: import('../../functions/illustrator/model/part-02').LayerComp[];
        pasteRemembersLayers: boolean;
        swatches: import('../../functions/illustrator/model/part-01').Swatch[];
        colorGroups?: import('../../functions/illustrator/model/part-01').ColorGroup[] | undefined;
        persistentSwatchLibraries?: string[] | undefined;
        graphicStyles: import('../../functions/illustrator/model/part-01').GraphicStyle[];
        defaultAppearance?:
          | import('../../functions/illustrator/model/part-01').Appearance
          | undefined;
        characterStyles: import('../../functions/illustrator/model/part-01').CharacterStyle[];
        paragraphStyles: import('../../functions/illustrator/model/part-01').ParagraphStyle[];
        brushes: import('../../functions/illustrator/model/part-02').BrushDef[];
        symbols: import('../../functions/illustrator/model/part-02').SymbolDef[];
        widthProfiles: {
          id: string;
          name: string;
          points: import('../../functions/illustrator/model/part-01').WidthPoint[];
        }[];
        rasterEffectsResolution: number;
        transparencyGrid: {
          show: boolean;
          size: number;
          light: string;
          dark: string;
        };
        recentColors: string[];
        variables: import('../../functions/illustrator/model/part-02').VariableDef[];
        dataSets: import('../../functions/illustrator/model/part-02').DataSet[];
        actions: import('../../functions/illustrator/model/part-02').ActionDef[];
        graphs: import('../../functions/illustrator/model/part-02').GraphSpec[];
        dimensions: import('../../functions/illustrator/model/part-02').DimensionSpec[];
        perspective: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
        perspectivePresets?:
          | {
              id: string;
              name: string;
              grid: import('../../functions/illustrator/model/part-02').PerspectiveGrid;
            }[]
          | undefined;
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
        assets: import('../../functions/illustrator/model/part-02').ExportAsset[];
        exportHistory: import('../../functions/illustrator/model/part-02').ExportHistoryEntry[];
        viewPrefs: {
          rulers: boolean;
          rulerUnit: 'pt' | 'mm' | 'cm' | 'in' | 'px';
          rulerOrigin: import('../../functions/illustrator/model/part-01').Vec;
          grid: boolean;
          gridSpacing: number;
          gridSubdivisions: number;
          snapToGrid: boolean;
          snapToPixel: boolean;
          guidesLocked: boolean;
          guideColor: string;
          trimView: boolean;
          outlinePreview: boolean;
          showArtboardNames: boolean;
          globalRulers: boolean;
          viewRotation: number;
          selectionTolerance: number;
          objectSelectionByPathOnly: boolean;
          highlightAnchorsOnHover: boolean;
          scaleStrokesAndEffects: boolean;
          usePreviewBounds: boolean;
          gridColor: string;
          gridInFront: boolean;
          guideStyle: 'solid' | 'dashed';
          pixelPreview: boolean;
          alignNewObjectsToPixelGrid: boolean;
          presentationMode: boolean;
          previewMode: 'gpu' | 'cpu' | 'outline';
          animatedZoom: boolean;
          scrubbyZoom: boolean;
        };
        nodes: import('../../functions/illustrator/model').VectorNode[];
      };
      nodeIds: string[];
    };
  };
  webDepthOp: {
    kind: 'mutation';
    input: {
      op:
        | 'auto-slices'
        | 'batch-advance'
        | 'batch-cancel'
        | 'batch-plan'
        | 'colour-add'
        | 'colour-delete'
        | 'colour-edit'
        | 'colour-lock'
        | 'colour-remap'
        | 'colour-sort'
        | 'colour-table'
        | 'colour-web-safe'
        | 'pdf-links'
        | 'slice-divide'
        | 'slice-from-drag'
        | 'slice-options';
      document?: Record<string, unknown> | undefined;
      from?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      to?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      sliceId?: string | undefined;
      patch?: Record<string, unknown> | undefined;
      rows?: number | undefined;
      columns?: number | undefined;
      palette?: string[] | undefined;
      table?:
        | {
            colour: string;
            locked: boolean;
            count: number;
          }[]
        | undefined;
      colour?: string | undefined;
      nextColour?: string | undefined;
      locked?: boolean | undefined;
      sortBy?: 'hue' | 'luminance' | 'popularity' | undefined;
      colours?: string[] | undefined;
      filenames?:
        | {
            filename: string;
            bytes?: number | undefined;
          }[]
        | undefined;
      items?:
        | {
            filename: string;
            bytes: number;
            state: 'cancelled' | 'done' | 'failed' | 'queued' | 'running';
            error?: string | undefined;
          }[]
        | undefined;
      settle?:
        | {
            ok: boolean;
            bytes?: number | undefined;
            error?: string | undefined;
          }
        | undefined;
    };
    output:
      | {
          table: import('../../functions/illustrator/web-depth').ColourTableEntry[];
          applied: boolean;
        }
      | {
          document: import('../../functions/illustrator/model/part-02').VectorDocument | null;
          slice: null;
          slices?: never;
          table?: never;
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          document: import('../../functions/illustrator/model/part-02').VectorDocument;
          slice: import('../../functions/illustrator/model/part-02').SliceDef | null;
          slices?: never;
          table?: never;
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document: import('../../functions/illustrator/model/part-02').VectorDocument | null;
          slices?: never;
          table?: never;
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document?: never;
          slices: import('../../functions/illustrator/model/part-02').SliceDef[];
          table?: never;
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document?: never;
          slices?: never;
          table: import('../../functions/illustrator/web-depth').ColourTableEntry[];
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document?: never;
          slices?: never;
          table?: never;
          mapping: Record<string, string>;
          annotations?: never;
          dicts?: never;
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document?: never;
          slices?: never;
          table?: never;
          mapping?: never;
          annotations: import('../../functions/illustrator/web-depth').PdfLinkAnnotation[];
          dicts: string[];
          items?: never;
          progress?: never;
        }
      | {
          slice?: never;
          document?: never;
          slices?: never;
          table?: never;
          mapping?: never;
          annotations?: never;
          dicts?: never;
          items: import('../../functions/illustrator/web-depth').BatchItem[];
          progress: import('../../functions/illustrator/web-depth').BatchProgress;
        };
  };
}

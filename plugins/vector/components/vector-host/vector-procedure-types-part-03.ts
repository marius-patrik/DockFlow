/** Vector server procedure input/output types (issue #319):
 * projected from the server illustrator router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
export interface VectorProcedureTypesPart03 {
  averageReverse: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      action: 'average-both' | 'average-horizontal' | 'average-vertical' | 'direction' | 'reverse';
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
      directions: {
        id: string;
        direction: import('../../functions/illustrator/path-operations').PathDirection;
      }[];
    };
  };
  collectAsset: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeIds: string[];
      name?: string | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  createOutlines: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeIds: string[];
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
    };
  };
  exportAnimatedSvg: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      mode?: 'fade' | 'pulse' | 'spin' | undefined;
    };
    output: {
      filename: string;
      svg: string;
      scope: string;
    };
  };
  exportForScreens: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      rows?:
        | {
            format: 'avif' | 'gif' | 'jpeg' | 'pdf' | 'png' | 'svg' | 'webp';
            scaleMode?: 'fit' | 'height' | 'scale' | 'width' | undefined;
            scale?: number | undefined;
            width?: number | undefined;
            height?: number | undefined;
            suffix?: string | undefined;
            quality?: number | undefined;
          }[]
        | undefined;
      rowsByArtboard?:
        | Record<
            string,
            {
              format: 'avif' | 'gif' | 'jpeg' | 'pdf' | 'png' | 'svg' | 'webp';
              scaleMode?: 'fit' | 'height' | 'scale' | 'width' | undefined;
              scale?: number | undefined;
              width?: number | undefined;
              height?: number | undefined;
              suffix?: string | undefined;
              quality?: number | undefined;
            }[]
          >
        | undefined;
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
  exportSlices: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      format?: 'gif' | 'jpeg' | 'png' | 'webp' | undefined;
      imageSrc?: string | undefined;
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
      imageMapHtml: string;
    };
  };
  glyphs: {
    kind: 'query';
    input: {
      fontFamily?: string | undefined;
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
  layoutThread: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeId: string;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      overflowText: string;
    };
  };
  livePaintMake: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      gapSize?: 'custom' | 'large' | 'medium' | 'small' | undefined;
      gap?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      groupId: string | null;
    };
  };
  makeSlices: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      source: 'drag' | 'guides' | 'selection';
      nodeIds?: string[] | undefined;
      start?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      end?:
        | {
            x: number;
            y: number;
          }
        | undefined;
      square?: boolean | undefined;
      fromCentre?: boolean | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      slices: import('../../functions/illustrator/model/part-02').SliceDef[];
    };
  };
  pasteSvg: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      svg: string;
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
      added: number;
    };
  };
  printDocument: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      settings?:
        | {
            copies?: number | undefined;
            collate?: boolean | undefined;
            reverseOrder?: boolean | undefined;
            range?: string | undefined;
            ignoreArtboards?: boolean | undefined;
            mediaWidth?: number | undefined;
            mediaHeight?: number | undefined;
            orientation?: 'landscape' | 'portrait' | undefined;
            scaleMode?: 'custom' | 'fit' | 'tile' | undefined;
            scalePercent?: number | undefined;
            tileOverlap?: number | undefined;
            marks?:
              | {
                  trim?: boolean | undefined;
                  registration?: boolean | undefined;
                  colorBars?: boolean | undefined;
                  pageInfo?: boolean | undefined;
                }
              | undefined;
            markOffset?: number | undefined;
            useDocumentBleed?: boolean | undefined;
            output?: 'composite' | 'separations' | undefined;
            convertSpotToProcess?: boolean | undefined;
            overprint?: 'discard' | 'preserve' | 'simulate' | undefined;
            flattener?: 'high' | 'low' | 'medium' | undefined;
            placement?:
              | 'bottom-center'
              | 'bottom-left'
              | 'bottom-right'
              | 'center'
              | 'middle-left'
              | 'middle-right'
              | 'top-center'
              | 'top-left'
              | 'top-right'
              | undefined;
            placementOffsetX?: number | undefined;
            placementOffsetY?: number | undefined;
            tileMode?: 'full' | 'imageable' | undefined;
            imageableMargin?: number | undefined;
            overprintBlack?: boolean | undefined;
            screening?:
              | {
                  mode?: 'host' | 'in-rip' | undefined;
                  resolutionDpi?: number | undefined;
                  frequencyLpi?: number | undefined;
                  angleOffset?: number | undefined;
                  spotFunction?:
                    | 'cross'
                    | 'diamond'
                    | 'ellipse'
                    | 'line'
                    | 'round'
                    | 'square'
                    | undefined;
                }
              | undefined;
            emulsion?: 'down' | 'up' | undefined;
            polarity?: 'negative' | 'positive' | undefined;
            printerResolutionDpi?: number | undefined;
          }
        | undefined;
    };
    output: {
      filename: string;
      base64: string;
      plan: import('../../functions/illustrator/prepress').PrintPage[];
      copies: number;
      collate: boolean;
      notes: string[];
    };
  };
  setWebAttributes: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeId: string;
      altText?: string | undefined;
      decorative?: boolean | undefined;
      hyperlink?: string | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  shaperScribble: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
      points: {
        x: number;
        y: number;
      }[];
      width?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      action: 'combine' | 'delete' | 'none';
      childIds: string[];
    };
  };
  traceImage: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeId?: string | undefined;
      base64?: string | undefined;
      options?:
        | {
            preset?: string | undefined;
            mode?: 'black-white' | 'color' | 'grayscale' | undefined;
            colors?: number | undefined;
            paths?: number | undefined;
            corners?: number | undefined;
            noise?: number | undefined;
            method?: 'abutting' | 'overlapping' | undefined;
            ignoreWhite?: boolean | undefined;
            snapCurvesToLines?: boolean | undefined;
            createFills?: boolean | undefined;
            createStrokes?: boolean | undefined;
            palette?: 'automatic' | 'document' | 'full-tone' | 'limited' | undefined;
            threshold?: number | undefined;
          }
        | undefined;
      expand?: boolean | undefined;
      keepSource?: boolean | undefined;
    };
    output:
      | {
          palette: string[];
          regionCount: number;
          anchorCount: number;
          document: import('../../functions/illustrator/model/part-02').VectorDocument;
          nodes: undefined;
          previewNodes: import('../../functions/illustrator/model').VectorNode[];
          groupId?: never;
        }
      | {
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
            colorGroups?:
              | import('../../functions/illustrator/model/part-01').ColorGroup[]
              | undefined;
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
          palette: string[];
          regionCount: number;
          anchorCount: number;
          groupId: string;
        };
  };
  updateSlice: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      sliceId: string;
      name?: string | undefined;
      url?: string | undefined;
      target?: string | undefined;
      altText?: string | undefined;
      background?: string | undefined;
      type?: 'html-text' | 'image' | 'no-image' | undefined;
      x?: number | undefined;
      y?: number | undefined;
      width?: number | undefined;
      height?: number | undefined;
      delete?: boolean | undefined;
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
        guides: import('../../functions/illustrator/model/part-02').GuideDef[];
        savedSelections: import('../../functions/illustrator/model/part-02').SavedSelection[];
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
        slices: import('../../functions/illustrator/model/part-02').SliceDef[];
      };
    };
  };
}

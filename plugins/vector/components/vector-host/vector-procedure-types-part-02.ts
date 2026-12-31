/** Vector server procedure input/output types (issue #319):
 * projected from the server illustrator router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
export interface VectorProcedureTypesPart02 {
  addUsedColorsToSwatches: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  batchExportStatus: {
    kind: 'mutation';
    input: {
      jobId: string;
      cancel?: boolean | undefined;
    };
    output: {
      progress: import('../../functions/illustrator/web-export').BatchExportProgress;
      filename: string | null;
      base64: string | null;
      files: {
        filename: string;
        bytes: number;
        width: number;
        height: number;
      }[];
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
      } | null;
    };
  };
  create: {
    kind: 'mutation';
    input: {
      name: string;
      document: Record<string, unknown>;
    };
    output: {
      id: number;
      name: string;
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      createdAt: string;
      updatedAt: string;
    };
  };
  exportAi: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      pdfCompatible?: boolean | undefined;
      template?: boolean | undefined;
      blackExport?: 'accurate' | 'rich' | undefined;
    };
    output: {
      filename: string;
      base64: string;
      pdfCompatible: boolean;
      notes: string[];
    };
  };
  exportEps: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      marks?:
        | {
            trim?: boolean | undefined;
            registration?: boolean | undefined;
            colorBars?: boolean | undefined;
            pageInfo?: boolean | undefined;
          }
        | undefined;
      blackExport?: 'accurate' | 'rich' | undefined;
    };
    output: {
      filename: string;
      text: string;
    };
  };
  exportRaster: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      format?: 'bmp' | 'gif' | 'jpeg' | 'png' | 'psd' | 'tga' | 'tiff' | 'webp' | undefined;
      scale?: number | undefined;
      quality?: number | undefined;
      transparent?: boolean | undefined;
    };
    output: {
      filename: string;
      base64: string;
      width: number;
      height: number;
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
  layoutText: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeId: string;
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
        nodes: (
          | {
              kind: 'path';
              id: string;
              name: string;
              subpaths: import('../../functions/illustrator/model').Subpath[];
              fillRule?: 'nonzero' | 'evenodd' | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'shape';
              id: string;
              name: string;
              shape: 'rect' | 'ellipse' | 'line' | 'polygon';
              x: number;
              y: number;
              width: number;
              height: number;
              live?: import('../../functions/illustrator/model/part-02').LiveShape | undefined;
              sides?: number | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'text';
              id: string;
              name: string;
              text: string;
              x: number;
              y: number;
              fontSize: number;
              mode?: import('../../functions/illustrator/model/part-02').TextMode | undefined;
              width?: number | undefined;
              height?: number | undefined;
              character?:
                | Partial<import('../../functions/illustrator/model/part-01').CharacterAttrs>
                | undefined;
              paragraph?:
                | Partial<import('../../functions/illustrator/model/part-01').ParagraphAttrs>
                | undefined;
              characterStyleId?: string | undefined;
              paragraphStyleId?: string | undefined;
              pathSubpaths?: import('../../functions/illustrator/model').Subpath[] | undefined;
              pathEffect?:
                | import('../../functions/illustrator/model/part-02').TypeOnPathEffect
                | undefined;
              pathFlip?: boolean | undefined;
              pathStartOffset?: number | undefined;
              threadNextId?: string | undefined;
              overflowText?: string | undefined;
              areaPathSubpaths?: import('../../functions/illustrator/model').Subpath[] | undefined;
              typeArea?:
                | import('../../functions/illustrator/model/part-01').TypeAreaOptions
                | undefined;
              wrap?:
                | import('../../functions/illustrator/model/part-01').TextWrapOptions
                | undefined;
              touchType?:
                | import('../../functions/illustrator/model/part-01').TouchTypeChar[]
                | undefined;
              story?: import('../../functions/illustrator/model/part-01').StoryOptions | undefined;
              pathSpacing?: number | undefined;
              pathStartBracket?: number | undefined;
              pathEndBracket?: number | undefined;
              glyphSubpaths?: import('../../functions/illustrator/model').Subpath[] | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'group';
              id: string;
              name: string;
              children: import('../../functions/illustrator/model').VectorNode[];
              clip?: boolean | undefined;
              clipAppearanceRetained?: boolean | undefined;
              opacityMask?:
                | import('../../functions/illustrator/model/part-02').OpacityMask
                | undefined;
              envelope?:
                | import('../../functions/illustrator/model/part-01').EnvelopeSpec
                | undefined;
              blend?: import('../../functions/illustrator/model/part-01').BlendSpec | undefined;
              livePaint?:
                | import('../../functions/illustrator/model/part-02').LivePaintSpec
                | undefined;
              shaper?: import('../../functions/illustrator/model/part-02').ShaperSpec | undefined;
              compoundShape?:
                | import('../../functions/illustrator/model/part-02').CompoundShapeSpec
                | undefined;
              repeat?: import('../../functions/illustrator/model/part-01').RepeatSpec | undefined;
              symbolSet?: boolean | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'symbol';
              id: string;
              name: string;
              symbolId: string;
              x: number;
              y: number;
              width: number;
              height: number;
              rotation?: number | undefined;
              overrides?:
                | {
                    fillColor?: string | undefined;
                    strokeColor?: string | undefined;
                    opacity?: number | undefined;
                  }
                | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'image';
              id: string;
              name: string;
              x: number;
              y: number;
              width: number;
              height: number;
              src?: string | undefined;
              linkPath?: string | undefined;
              embedded: boolean;
              naturalWidth: number;
              naturalHeight: number;
              colorSpace: string;
              format: string;
              crop?:
                | {
                    top: number;
                    right: number;
                    bottom: number;
                    left: number;
                  }
                | undefined;
              linkStatus?: 'ok' | 'modified' | 'missing' | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
            }
          | {
              kind: 'path';
              id: string;
              name: string;
              subpaths: import('../../functions/illustrator/model').Subpath[];
              fillRule?: 'nonzero' | 'evenodd' | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
              glyphSubpaths: import('../../functions/illustrator/model').Subpath[];
              overflowText?: string | undefined;
            }
          | {
              kind: 'shape';
              id: string;
              name: string;
              shape: 'rect' | 'ellipse' | 'line' | 'polygon';
              x: number;
              y: number;
              width: number;
              height: number;
              live?: import('../../functions/illustrator/model/part-02').LiveShape | undefined;
              sides?: number | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
              glyphSubpaths: import('../../functions/illustrator/model').Subpath[];
              overflowText?: string | undefined;
            }
          | {
              kind: 'group';
              id: string;
              name: string;
              children: import('../../functions/illustrator/model').VectorNode[];
              clip?: boolean | undefined;
              clipAppearanceRetained?: boolean | undefined;
              opacityMask?:
                | import('../../functions/illustrator/model/part-02').OpacityMask
                | undefined;
              envelope?:
                | import('../../functions/illustrator/model/part-01').EnvelopeSpec
                | undefined;
              blend?: import('../../functions/illustrator/model/part-01').BlendSpec | undefined;
              livePaint?:
                | import('../../functions/illustrator/model/part-02').LivePaintSpec
                | undefined;
              shaper?: import('../../functions/illustrator/model/part-02').ShaperSpec | undefined;
              compoundShape?:
                | import('../../functions/illustrator/model/part-02').CompoundShapeSpec
                | undefined;
              repeat?: import('../../functions/illustrator/model/part-01').RepeatSpec | undefined;
              symbolSet?: boolean | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
              glyphSubpaths: import('../../functions/illustrator/model').Subpath[];
              overflowText?: string | undefined;
            }
          | {
              kind: 'symbol';
              id: string;
              name: string;
              symbolId: string;
              x: number;
              y: number;
              width: number;
              height: number;
              rotation?: number | undefined;
              overrides?:
                | {
                    fillColor?: string | undefined;
                    strokeColor?: string | undefined;
                    opacity?: number | undefined;
                  }
                | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
              glyphSubpaths: import('../../functions/illustrator/model').Subpath[];
              overflowText?: string | undefined;
            }
          | {
              kind: 'image';
              id: string;
              name: string;
              x: number;
              y: number;
              width: number;
              height: number;
              src?: string | undefined;
              linkPath?: string | undefined;
              embedded: boolean;
              naturalWidth: number;
              naturalHeight: number;
              colorSpace: string;
              format: string;
              crop?:
                | {
                    top: number;
                    right: number;
                    bottom: number;
                    left: number;
                  }
                | undefined;
              linkStatus?: 'ok' | 'modified' | 'missing' | undefined;
              appearance: import('../../functions/illustrator/model/part-01').Appearance;
              visible: boolean;
              locked: boolean;
              altText?: string | undefined;
              decorative?: boolean | undefined;
              hyperlink?: string | undefined;
              layerId?: string | undefined;
              glyphSubpaths: import('../../functions/illustrator/model').Subpath[];
              overflowText?: string | undefined;
            }
        )[];
      };
      lines: {
        text: string;
        width: number;
      }[];
      overflowText: string;
      width: number;
      height: number;
    };
  };
  livePaintGap: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
      gapSize: 'custom' | 'large' | 'medium' | 'small';
      gap?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  livePaintRelease: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
    };
  };
  packageDocument: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      filename: string;
      base64: string;
      files: string[];
      report: string;
    };
  };
  placeImage: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      name?: string | undefined;
      base64?: string | undefined;
      linkPath?: string | undefined;
      embedded?: boolean | undefined;
      x?: number | undefined;
      y?: number | undefined;
      width?: number | undefined;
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
      nodeId: string;
      effectivePpi: number;
    };
  };
  saveForWeb: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      format?: 'gif' | 'jpeg' | 'png' | 'svg' | 'webp' | undefined;
      quality?: number | undefined;
      progressive?: boolean | undefined;
      blur?: number | undefined;
      embedIcc?: boolean | undefined;
      includeMetadata?: boolean | undefined;
      paletteColors?: number | undefined;
      paletteMethod?: 'adaptive' | 'perceptual' | 'selective' | 'web' | undefined;
      dither?: number | undefined;
      transparency?: boolean | undefined;
      matte?: string | undefined;
      colourTableEdits?: Record<string, string> | undefined;
      lockedColours?: string[] | undefined;
      svgDecimals?: number | undefined;
      svgMinify?: boolean | undefined;
      svgResponsive?: boolean | undefined;
      svgCssMode?: 'presentation-attributes' | 'style-attributes' | 'style-element' | undefined;
      compare?: '1-up' | '2-up' | '4-up' | undefined;
    };
    output: {
      filename: string;
      base64: string;
      bytes: number;
      palette: string[];
      colourTable: Record<string, string>;
      colourTableRows: import('../../functions/illustrator/web-export/part-02').ColourTableRow[];
      colourTableApplied: {
        from: string;
        to: string;
      }[];
      colourTableIgnored: {
        from: string;
        to: string;
        reason: 'invalid' | 'locked' | 'unknown';
      }[];
      variants: {
        label: string;
        format: string;
        bytes: number;
        base64: string;
      }[];
    };
  };
  shaperGroup: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      scribbleWidth?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      groupId: string | null;
    };
  };
  textOp: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      op: 'find-replace' | 'lower' | 'sentence' | 'smart-punctuation' | 'title' | 'upper';
      nodeIds?: string[] | undefined;
      find?: string | undefined;
      replace?: string | undefined;
      caseSensitive?: boolean | undefined;
      wholeWord?: boolean | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      count: number;
    };
  };
  updateLink: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeId: string;
      action: 'crop' | 'embed' | 'go-to' | 'relink' | 'reset-crop' | 'unembed';
      linkPath?: string | undefined;
      base64?: string | undefined;
      crop?:
        | {
            top: number;
            right: number;
            bottom: number;
            left: number;
          }
        | undefined;
    };
    output:
      | {
          document: import('../../functions/illustrator/model/part-02').VectorDocument;
          bounds: {
            x: number;
            y: number;
            width: number;
            height: number;
          };
          filename?: never;
          base64?: never;
        }
      | {
          bounds?: never;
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
          filename: string;
          base64: string;
        }
      | {
          bounds?: never;
          filename?: never;
          base64?: never;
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
            nodes: (
              | {
                  kind: 'path';
                  id: string;
                  name: string;
                  subpaths: import('../../functions/illustrator/model').Subpath[];
                  fillRule?: 'nonzero' | 'evenodd' | undefined;
                  appearance: import('../../functions/illustrator/model/part-01').Appearance;
                  visible: boolean;
                  locked: boolean;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
              | {
                  kind: 'shape';
                  id: string;
                  name: string;
                  shape: 'rect' | 'ellipse' | 'line' | 'polygon';
                  x: number;
                  y: number;
                  width: number;
                  height: number;
                  live?: import('../../functions/illustrator/model/part-02').LiveShape | undefined;
                  sides?: number | undefined;
                  appearance: import('../../functions/illustrator/model/part-01').Appearance;
                  visible: boolean;
                  locked: boolean;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
              | {
                  kind: 'text';
                  id: string;
                  name: string;
                  text: string;
                  x: number;
                  y: number;
                  fontSize: number;
                  mode?: import('../../functions/illustrator/model/part-02').TextMode | undefined;
                  width?: number | undefined;
                  height?: number | undefined;
                  character?:
                    | Partial<import('../../functions/illustrator/model/part-01').CharacterAttrs>
                    | undefined;
                  paragraph?:
                    | Partial<import('../../functions/illustrator/model/part-01').ParagraphAttrs>
                    | undefined;
                  characterStyleId?: string | undefined;
                  paragraphStyleId?: string | undefined;
                  pathSubpaths?: import('../../functions/illustrator/model').Subpath[] | undefined;
                  pathEffect?:
                    | import('../../functions/illustrator/model/part-02').TypeOnPathEffect
                    | undefined;
                  pathFlip?: boolean | undefined;
                  pathStartOffset?: number | undefined;
                  threadNextId?: string | undefined;
                  overflowText?: string | undefined;
                  areaPathSubpaths?:
                    | import('../../functions/illustrator/model').Subpath[]
                    | undefined;
                  typeArea?:
                    | import('../../functions/illustrator/model/part-01').TypeAreaOptions
                    | undefined;
                  wrap?:
                    | import('../../functions/illustrator/model/part-01').TextWrapOptions
                    | undefined;
                  touchType?:
                    | import('../../functions/illustrator/model/part-01').TouchTypeChar[]
                    | undefined;
                  story?:
                    | import('../../functions/illustrator/model/part-01').StoryOptions
                    | undefined;
                  pathSpacing?: number | undefined;
                  pathStartBracket?: number | undefined;
                  pathEndBracket?: number | undefined;
                  glyphSubpaths?: import('../../functions/illustrator/model').Subpath[] | undefined;
                  appearance: import('../../functions/illustrator/model/part-01').Appearance;
                  visible: boolean;
                  locked: boolean;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
              | {
                  kind: 'group';
                  id: string;
                  name: string;
                  children: import('../../functions/illustrator/model').VectorNode[];
                  clip?: boolean | undefined;
                  clipAppearanceRetained?: boolean | undefined;
                  opacityMask?:
                    | import('../../functions/illustrator/model/part-02').OpacityMask
                    | undefined;
                  envelope?:
                    | import('../../functions/illustrator/model/part-01').EnvelopeSpec
                    | undefined;
                  blend?: import('../../functions/illustrator/model/part-01').BlendSpec | undefined;
                  livePaint?:
                    | import('../../functions/illustrator/model/part-02').LivePaintSpec
                    | undefined;
                  shaper?:
                    | import('../../functions/illustrator/model/part-02').ShaperSpec
                    | undefined;
                  compoundShape?:
                    | import('../../functions/illustrator/model/part-02').CompoundShapeSpec
                    | undefined;
                  repeat?:
                    | import('../../functions/illustrator/model/part-01').RepeatSpec
                    | undefined;
                  symbolSet?: boolean | undefined;
                  appearance: import('../../functions/illustrator/model/part-01').Appearance;
                  visible: boolean;
                  locked: boolean;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
              | {
                  kind: 'symbol';
                  id: string;
                  name: string;
                  symbolId: string;
                  x: number;
                  y: number;
                  width: number;
                  height: number;
                  rotation?: number | undefined;
                  overrides?:
                    | {
                        fillColor?: string | undefined;
                        strokeColor?: string | undefined;
                        opacity?: number | undefined;
                      }
                    | undefined;
                  appearance: import('../../functions/illustrator/model/part-01').Appearance;
                  visible: boolean;
                  locked: boolean;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
              | {
                  kind?: 'image' | undefined;
                  id?: string | undefined;
                  name?: string | undefined;
                  x?: number | undefined;
                  y?: number | undefined;
                  width?: number | undefined;
                  height?: number | undefined;
                  src?: string | undefined;
                  linkPath?: string | undefined;
                  embedded?: boolean | undefined;
                  naturalWidth?: number | undefined;
                  naturalHeight?: number | undefined;
                  colorSpace?: string | undefined;
                  format?: string | undefined;
                  crop?:
                    | {
                        top: number;
                        right: number;
                        bottom: number;
                        left: number;
                      }
                    | undefined;
                  linkStatus?: 'ok' | 'modified' | 'missing' | undefined;
                  appearance:
                    | import('../../functions/illustrator/model/part-01').Appearance
                    | undefined;
                  visible?: boolean | undefined;
                  locked?: boolean | undefined;
                  altText?: string | undefined;
                  decorative?: boolean | undefined;
                  hyperlink?: string | undefined;
                  layerId?: string | undefined;
                }
            )[];
          };
        };
  };
}

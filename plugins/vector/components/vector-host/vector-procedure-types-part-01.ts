/** Vector server procedure input/output types (issue #319):
 * projected from the server illustrator router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
export interface VectorProcedureTypesPart01 {
  accessibility: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      vision?: 'achromatopsia' | 'deuteranopia' | 'protanopia' | 'tritanopia' | undefined;
    };
    output: {
      tree: import('../../functions/illustrator/web-export/part-01').AccessibilityNode[];
      simulation: {
        from: string;
        to: string;
      }[];
      contrast: {
        label: string;
        ratio: number;
        passesAA: boolean;
        passesAAA: boolean;
      }[];
    };
  };
  batchExportStart: {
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
      template?: string | undefined;
    };
    output: {
      jobId: string;
      total: number;
      progress: import('../../functions/illustrator/web-export').BatchExportProgress;
    };
  };
  copyAsSvg: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      nodeIds?: string[] | undefined;
      artboardId?: string | undefined;
      scale?: number | undefined;
      format?: 'png' | 'svg' | undefined;
    };
    output:
      | {
          format: 'png';
          base64: string;
          svg: string;
        }
      | {
          format: 'svg';
          svg: string;
          base64: string;
        };
  };
  expandGradient: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      count?: number | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
    };
  };
  exportDxf: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      filename: string;
      text: string;
    };
  };
  exportPdf: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      preset?:
        | 'high-quality-print'
        | 'illustrator-default'
        | 'pdfx-1a'
        | 'pdfx-3'
        | 'pdfx-4'
        | 'press-quality'
        | 'smallest-file'
        | undefined;
      marks?:
        | {
            trim?: boolean | undefined;
            registration?: boolean | undefined;
            colorBars?: boolean | undefined;
            pageInfo?: boolean | undefined;
          }
        | undefined;
      markOffset?: number | undefined;
      preserveEditing?: boolean | undefined;
      blackExport?: 'accurate' | 'rich' | undefined;
    };
    output: {
      filename: string;
      base64: string;
      pages: number;
      preset:
        | 'high-quality-print'
        | 'illustrator-default'
        | 'pdfx-1a'
        | 'pdfx-3'
        | 'pdfx-4'
        | 'press-quality'
        | 'smallest-file';
      notes: string[];
    };
  };
  exportSvgz: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
    };
    output: {
      filename: string;
      base64: string;
    };
  };
  importSvg: {
    kind: 'mutation';
    input: {
      svg: string;
      name?: string | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  livePaintExpand: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
      mergeSameFill?: boolean | undefined;
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      nodeIds: string[];
    };
  };
  livePaintPaintFace: {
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
      faceId?: string | undefined;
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
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      faceId: string | null;
    };
  };
  outlineStroke: {
    kind: 'mutation';
    input: {
      lines: {
        points: [number, number][];
        closed?: boolean | undefined;
      }[];
      weight: number;
      cap?: 'butt' | 'projecting' | 'round' | undefined;
      join?: 'bevel' | 'miter' | 'round' | undefined;
      miterLimit?: number | undefined;
    };
    output: {
      rings: import('../../functions/illustrator/pathfinder').Ring[];
      subpaths: import('../../functions/illustrator/model').Subpath[];
    };
  };
  pathfinder: {
    kind: 'mutation';
    input: {
      op:
        | 'crop'
        | 'divide'
        | 'exclude'
        | 'intersect'
        | 'merge'
        | 'minusBack'
        | 'minusFront'
        | 'outline'
        | 'trim'
        | 'unite';
      operands: [number, number][][][];
      groupKeys?: string[] | undefined;
      options?:
        | {
            precision?: number | undefined;
            removeRedundantPoints?: boolean | undefined;
            divideRemoveUnpainted?: boolean | undefined;
            outlineRemoveUnpainted?: boolean | undefined;
          }
        | undefined;
      painted?: boolean[] | undefined;
    };
    output: {
      pieces: {
        rings: import('../../functions/illustrator/pathfinder').Ring[];
        operand: number;
        subpaths: import('../../functions/illustrator/model').Subpath[];
      }[];
    };
  };
  recolor: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      mode: 'desaturate' | 'grayscale' | 'invert' | 'saturate';
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  shaperEdit: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      groupId: string;
      childId: string;
      dx?: number | undefined;
      dy?: number | undefined;
      scale?: number | undefined;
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
    };
    output: {
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
    };
  };
  splitIntoGrid: {
    kind: 'mutation';
    input: {
      document: Record<string, unknown>;
      ids: string[];
      options?:
        | {
            rows?: number | undefined;
            columns?: number | undefined;
            rowGutter?: number | undefined;
            columnGutter?: number | undefined;
            totalWidth?: number | undefined;
            totalHeight?: number | undefined;
            addGuides?: boolean | undefined;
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
    };
  };
  update: {
    kind: 'mutation';
    input: {
      id: number;
      name?: string | undefined;
      document?: Record<string, unknown> | undefined;
      baseUpdatedAt?: string | undefined;
    };
    output: {
      id: number;
      name: string;
      document: import('../../functions/illustrator/model/part-02').VectorDocument;
      createdAt: string;
      updatedAt: string;
    };
  };
}

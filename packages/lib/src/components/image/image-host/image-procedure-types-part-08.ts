/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  ColorMode,
  EmbeddedProfileReport,
  ImageDocument,
  WorkingProfile,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart08 {
  accessibilityPrefs: {
    kind: 'query';
    input: void;
    output: import('@dockflow/lib/image/image-access-formats/part-01').AccessibilityPrefs;
  };
  activateFont: {
    kind: 'mutation';
    input: {
      id: string;
      family: string;
    };
    output: {
      activated: string[];
      status: {
        family: string;
        available: boolean;
        activated: boolean;
        status: 'activated' | 'available' | 'missing';
      }[];
    };
  };
  applyCubeLut: {
    kind: 'mutation';
    input: {
      id: string;
      text: string;
    };
    output: ImageDocument;
  };
  backgroundExport: {
    kind: 'mutation';
    input: {
      id: string;
      format?: 'avif' | 'gif' | 'jpeg' | 'png' | 'tiff' | 'webp' | undefined;
      quality?: number | undefined;
    };
    output: {
      job: import('@dockflow/lib/image/image-engine/part-01').EngineJob;
    };
  };
  cancelEngineJob: {
    kind: 'mutation';
    input: {
      jobId: string;
    };
    output: {
      job: import('@dockflow/lib/image/image-engine/part-01').EngineJob;
    };
  };
  contrastCheck: {
    kind: 'query';
    input: {
      foreground: string;
      background: string;
    };
    output: {
      ratio: number;
      aaNormal: boolean;
      aaLarge: boolean;
      aaaNormal: boolean;
      aaaLarge: boolean;
      uiComponents: boolean;
    };
  };
  describeDocument: {
    kind: 'query';
    input: {
      id: string;
      locale?: 'cs' | 'en' | 'sk' | undefined;
    };
    output: {
      description: string;
      layers: {
        id: string;
        name: string;
        description: string;
        altText: string | null;
      }[];
      altText: string | null;
    };
  };
  documentChecksum: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      engineVersion: string;
      width: number;
      height: number;
      checksum: string;
      layers: number;
    };
  };
  documentFonts: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      used: string[];
      available: string[];
      activated: string[];
      status: {
        family: string;
        available: boolean;
        activated: boolean;
        status: 'activated' | 'available' | 'missing';
      }[];
    };
  };
  engineJobResult: {
    kind: 'query';
    input: {
      jobId: string;
    };
    output: {
      job: import('@dockflow/lib/image/image-engine/part-01').EngineJob;
      result: {
        name: string;
        dataBase64: string;
      } | null;
    };
  };
  engineJobs: {
    kind: 'query';
    input:
      | {
          id?: string | undefined;
        }
      | undefined;
    output: {
      jobs: import('@dockflow/lib/image/image-engine/part-01').EngineJob[];
      summary: {
        total: number;
        byStatus: Record<import('@dockflow/lib/image/image-engine/part-01').JobStatus, number>;
        documents: string[];
      };
    };
  };
  engineReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      engineVersion: string;
      canvas: {
        ok: boolean;
        width: number;
        height: number;
        format: 'psb' | 'psd';
        megapixels: number;
        bytesRgba8: number;
        errors: string[];
      };
      tiles: {
        tileSize: number;
        cols: number;
        rows: number;
        count: number;
        width: number;
        height: number;
      };
      mipLevels: import('@dockflow/lib/image/image-engine/part-01').MipLevel[];
      mipBytesRgba8: number;
      precision: {
        bitDepth: import('@dockflow/lib/image/image-engine/part-01').BitDepthPath;
        representation: string;
        maxValue: number;
        bytesPerChannel: number;
        bytesPerPixel: number;
        note: string;
      };
      compositeOrder: (
        | 'adjustment layers apply to the composite below'
        | 'blend mode against backdrop'
        | 'clipping to base layer alpha'
        | 'fill opacity (pixels only, styles unaffected)'
        | 'group pass-through blends children with backdrop; isolated group composites first'
        | 'layer mask + vector mask'
        | 'layer opacity'
        | 'layer pixels (smart-object / type / shape / frame render cache)'
        | 'layer styles (shadow/glow/stroke/overlays/satin/bevel)'
        | 'proof / gamut / colour-blind simulation at display only'
        | 'smart filters (in stack order)'
      )[];
      nonDestructive: {
        layers: {
          name: string;
          kind: string;
          reEditable: boolean;
          features: string[];
        }[];
        reEditableCount: number;
        total: number;
        fullyNonDestructive: boolean;
      };
      layers: {
        id: string;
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
        bounds: {
          bounds: import('@dockflow/lib/image/image-engine/part-01').LayerBounds;
          beyondCanvas: boolean;
          overflow: {
            left: number;
            top: number;
            right: number;
            bottom: number;
          };
          onCanvas: {
            x: number;
            y: number;
            width: number;
            height: number;
          } | null;
          fullyOffCanvas: boolean;
        };
      }[];
      colourPipeline: {
        workingSpace: WorkingProfile;
        colorMode: ColorMode;
        gammaCorrectBlending: string;
        dithering: string;
      };
    };
  };
  exportCubeLut: {
    kind: 'query';
    input: {
      grade: 'contrast' | 'cool' | 'identity' | 'mono' | 'warm';
      size?: number | undefined;
    };
    output: {
      name: string;
      text: string;
    };
  };
  exportFormat: {
    kind: 'query';
    input: {
      id: string;
      format:
        | 'avif'
        | 'bmp'
        | 'cineon'
        | 'dpx'
        | 'exr'
        | 'gif'
        | 'hdr'
        | 'ico'
        | 'iff'
        | 'jp2'
        | 'jpeg'
        | 'jxl'
        | 'pam'
        | 'pbm'
        | 'pcx'
        | 'pgm'
        | 'png'
        | 'ppm'
        | 'psb'
        | 'psd'
        | 'sgi'
        | 'tga'
        | 'tiff'
        | 'wbmp'
        | 'webp';
      quality?: number | undefined;
      exrPixelType?: 'float' | 'half' | undefined;
      exrCompression?: 'none' | 'rle' | 'zip' | 'zips' | undefined;
      exrAlpha?: boolean | undefined;
      hdrRle?: boolean | undefined;
      legacyBitDepth?: 8 | 10 | 12 | 16 | 32 | undefined;
      legacyAlpha?: boolean | undefined;
      legacyCompression?: boolean | undefined;
      cineonMode?: 'density' | 'rec709' | undefined;
      dpxTransfer?: 'bt709' | 'density' | 'linear' | 'srgb' | undefined;
      jp2BitDepth?: 8 | 16 | undefined;
      jp2Alpha?: boolean | undefined;
      jp2Lossless?: boolean | undefined;
      jp2CompressionRatio?: number | undefined;
      jp2Container?: 'j2k' | 'jp2' | 'jpx' | undefined;
      jp2ColourSpace?:
        | 'adobe-rgb'
        | 'cmyk'
        | 'display-p3'
        | 'prophoto'
        | 'srgb'
        | 'sycc'
        | undefined;
      jp2EmbedProfile?: boolean | undefined;
      jp2ResolutionDpi?: number | undefined;
      jp2CmykGcr?: number | undefined;
      jp2CmykInkLimit?: number | undefined;
      iccEmbed?: boolean | undefined;
      iccSpace?: 'adobe-rgb' | 'display-p3' | 'document' | 'prophoto' | 'srgb' | undefined;
      jxlLossless?: boolean | undefined;
      jxlQuality?: number | undefined;
      jxlAlpha?: boolean | undefined;
      jxlEffort?: number | undefined;
    };
    output: {
      name: string;
      mimeType: string;
      dataBase64: string;
      bytes: number;
      icc: {
        embedded: boolean;
        space: string | null;
      };
    };
  };
  exportSwatches: {
    kind: 'query';
    input: {
      format: 'aco' | 'ase';
      swatches: {
        name: string;
        r: number;
        g: number;
        b: number;
      }[];
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  fidelityReport: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      format: string;
      oversize: boolean;
      features: import('@dockflow/lib/image/image-access-formats/part-03').FidelityFeature[];
      warnings: string[];
      compositeIncluded: boolean;
      thumbnailIncluded: boolean;
    };
  };
  formatCatalogue: {
    kind: 'query';
    input: void;
    output: {
      formats: import('@dockflow/lib/image/image-access-formats/part-02').FormatEntry[];
    };
  };
  importFormat: {
    kind: 'mutation';
    input: {
      name: string;
      dataBase64: string;
      profileAction?: 'assign' | 'convert' | 'discard' | 'use-embedded' | undefined;
      workingSpace?: 'adobe-rgb' | 'display-p3' | 'prophoto' | 'srgb' | undefined;
    };
    output: {
      doc: ImageDocument;
      format: string | null;
      profile: EmbeddedProfileReport | null;
    };
  };
  journal: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      entries: import('@dockflow/lib/image/image-engine/part-01').JournalEntry[];
      recovery: {
        recoverable: boolean;
        restoreTo: import('@dockflow/lib/image/image-engine/part-01').JournalEntry | null;
        discardedEntries: number;
        totalEntries: number;
      };
    };
  };
  keyboardCommands: {
    kind: 'query';
    input:
      | {
          locale?: 'cs' | 'en' | 'sk' | undefined;
        }
      | undefined;
    output: {
      commands: {
        id: string;
        keys: string;
        group: 'file' | 'layers' | 'painting' | 'panels' | 'selection' | 'tools' | 'type' | 'view';
        label: string;
      }[];
    };
  };
  licenseStock: {
    kind: 'mutation';
    input: {
      id: string;
      assetId: string;
    };
    output: {
      doc: ImageDocument;
      licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
      plan: {
        assetId: string;
        watermark: boolean;
        watermarkText: string | null;
        licenseRequiredOnExport: boolean;
        attribution: string;
        terms: string;
      };
    };
  };
  menuCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
          customisation?:
            | {
                id: string;
                hidden?: boolean | undefined;
                color?: string | null | undefined;
              }[]
            | undefined;
        }
      | undefined;
    output: {
      summary: {
        menus: string[];
        total: number;
        available: number;
        statusOnly: number;
        withShortcut: number;
      };
      menus: {
        menu: string;
        items: {
          id: string;
          label: string;
          shortcut?: string;
          status: import('@dockflow/lib/image/image-engine/part-01').MenuItemStatus;
          backing?: string;
          note?: string;
          color: string | null;
        }[];
      }[];
      matches: {
        id: string;
        label: string;
        shortcut?: string;
        status: import('@dockflow/lib/image/image-engine/part-01').MenuItemStatus;
        backing?: string;
        note?: string;
        menu: string;
      }[];
    };
  };
  placeStock: {
    kind: 'mutation';
    input: {
      id: string;
      assetId: string;
    };
    output: {
      doc: ImageDocument;
      plan: {
        assetId: string;
        watermark: boolean;
        watermarkText: string | null;
        licenseRequiredOnExport: boolean;
        attribution: string;
        terms: string;
      };
    };
  };
  recordJournal: {
    kind: 'mutation';
    input: {
      id: string;
      operation: string;
    };
    output: {
      entry?: import('@dockflow/lib/image/image-engine/part-01').JournalEntry | undefined;
    };
  };
  renderMip: {
    kind: 'query';
    input: {
      id: string;
      level?: number | undefined;
      zoom?: number | undefined;
    };
    output: {
      mip: import('@dockflow/lib/image/image-engine/part-01').MipLevel;
      pngBase64: string;
      checksum: string;
    };
  };
  renderTile: {
    kind: 'query';
    input: {
      id: string;
      tx: number;
      ty: number;
    };
    output: {
      rect: NonNullable<
        ReturnType<typeof import('@dockflow/lib/image/image-engine/part-01').tileRect>
      >;
      pngBase64: string;
      checksum: string;
    };
  };
  saveAccessibilityPrefs: {
    kind: 'mutation';
    input: {
      prefs: Record<string, unknown>;
    };
    output: import('@dockflow/lib/image/image-access-formats/part-01').AccessibilityPrefs;
  };
  searchStock: {
    kind: 'query';
    input: {
      query?: string | undefined;
      category?: string | undefined;
    };
    output: {
      assets: import('@dockflow/lib/image/image-collaboration/part-02').StockAsset[];
      categories: string[];
    };
  };
  setAltText: {
    kind: 'mutation';
    input: {
      id: string;
      layerId?: string | undefined;
      altText: string | null;
    };
    output: ImageDocument;
  };
  shareLibrary: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      kind: 'actions' | 'brushes' | 'gradients' | 'library' | 'presets' | 'styles' | 'swatches';
      visibility: 'invite-only' | 'team';
      sharedWith: {
        email: string;
        role: 'commenter' | 'editor' | 'viewer';
      }[];
      itemCount: number;
    };
    output: {
      libraries: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibrary[];
    };
  };
  sharedLibraries: {
    kind: 'query';
    input: void;
    output: {
      id: string;
      name: string;
      kind: import('@dockflow/lib/image/image-collaboration/part-01').SharedLibraryKind;
      ownerId: string;
      visibility: 'team' | 'invite-only';
      sharedWith: {
        email: string;
        role: import('@dockflow/lib/image/image-collaboration/part-01').InviteRole;
      }[];
      itemCount: number;
      updatedAt: string;
      documentId: string;
    }[];
  };
  shortcutCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
          platform?: 'linux' | 'mac' | 'windows' | undefined;
        }
      | undefined;
    output: {
      shortcuts: {
        command: string;
        label: string;
        group: string;
        keys: string;
        rebindable: true;
        displayKeys: string;
      }[];
      total: number;
      toolGroups: {
        key: string;
        tools: string[];
      }[];
      conflicts: {
        shellConflicts: {
          command: string;
          keys: string;
          resolution: string;
        }[];
        duplicateKeys: {
          keys: string;
          commands: string[];
        }[];
      };
    };
  };
  stockLicenseStatus: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      placed: {
        layerId: string;
        layerName: string;
        assetId: string;
        licensed: boolean;
        plan: {
          assetId: string;
          watermark: boolean;
          watermarkText: string | null;
          licenseRequiredOnExport: boolean;
          attribution: string;
          terms: string;
        } | null;
      }[];
      licenses: import('@dockflow/lib/image/image-collaboration/part-01').StockLicense[];
    };
  };
  teamWorkspace: {
    kind: 'query';
    input: void;
    output: {
      summary: {
        sharedWithMe: number;
        sharedByMe: number;
        pendingInvites: number;
        unresolvedComments: number;
        libraries: number;
        libraryItems: number;
      };
      documents: {
        documentId: string;
        ownerId: string;
        role: import('@dockflow/lib/image/image-collaboration/part-01').CollabRole | null;
        unresolvedComments: number;
        presence: number;
        libraries: number;
        updatedAt: string;
      }[];
    };
  };
  toolOptionsCatalogue: {
    kind: 'query';
    input:
      | {
          query?: string | undefined;
        }
      | undefined;
    output: {
      tools: import('@dockflow/lib/image/image-options/part-01').ToolOptionsDef[];
      total: number;
    };
  };
  webCompanionStatus: {
    kind: 'query';
    input: {
      width: number;
      touch?: boolean | undefined;
    };
    output: {
      formFactor: string;
      widthPx: number;
      touch: boolean;
      layout: string;
      commentPins: boolean;
      coEditing: string;
      offlineCache: boolean;
    };
  };
}

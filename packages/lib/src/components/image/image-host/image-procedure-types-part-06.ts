/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type {
  BatchResult,
  ImageDocument,
} from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart06 {
  applyDataSet: {
    kind: 'mutation';
    input: {
      id: string;
      dataSetId: string;
    };
    output: {
      applied: string[];
      skipped: string[];
      doc: ImageDocument;
    };
  };
  automationState: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      automation: import('@dockflow/lib/image/image-automation').AutomationState;
      sampleSets: import('@dockflow/lib/image/image-automation').ActionSet[];
    };
  };
  batchProcess: {
    kind: 'mutation';
    input: {
      ids: string[];
      actionId?: string | undefined;
      useSampleSets?: boolean | undefined;
      formats: {
        format: 'jpeg' | 'png' | 'psd' | 'tiff' | 'webp';
        quality?: number | undefined;
        resizeToFit?:
          | {
              width: number;
              height: number;
            }
          | undefined;
        convertToSrgb?: boolean | undefined;
      }[];
      nameTemplate?: string | undefined;
      startSerial?: number | undefined;
      copyright?: string | undefined;
    };
    output: BatchResult;
  };
  contactSheet: {
    kind: 'mutation';
    input: {
      ids: string[];
      columns?: number | undefined;
      labels?: boolean | undefined;
    };
    output: {
      name: string;
      pngBase64: string;
    };
  };
  defineVariable: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      kind: 'pixel' | 'text' | 'visibility';
      layerId: string;
    };
    output: ImageDocument;
  };
  deleteWorkspace: {
    kind: 'mutation';
    input: {
      workspaceId: string;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  exportActionSet: {
    kind: 'mutation';
    input: {
      id: string;
      setId: string;
    };
    output: {
      name: string;
      content: string;
    };
  };
  exportDataSets: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: {
      files: {
        name: string;
        pngBase64: string;
      }[];
    };
  };
  exportGif: {
    kind: 'mutation';
    input: {
      id: string;
      dither?: boolean | undefined;
      width?: number | undefined;
    };
    output: {
      gifBase64: string;
      bytes: number;
    };
  };
  exportVideo: {
    kind: 'mutation';
    input: {
      id: string;
      format?: 'mp4' | 'webm' | undefined;
      fps?: number | undefined;
      width?: number | undefined;
      range?:
        | {
            startSec: number;
            endSec: number;
          }
        | undefined;
      alpha?: boolean | undefined;
    };
    output: {
      videoBase64: string;
      bytes: number;
      format: 'mp4' | 'webm';
    };
  };
  heightfieldObj: {
    kind: 'query';
    input: {
      id: string;
      layerId: string;
      depth?: number | undefined;
      step?: number | undefined;
    };
    output: {
      obj: string;
    };
  };
  importActionSet: {
    kind: 'mutation';
    input: {
      id: string;
      content: string;
      replace?: boolean | undefined;
    };
    output: ImageDocument;
  };
  importDataSets: {
    kind: 'mutation';
    input: {
      id: string;
      csv: string;
      replace?: boolean | undefined;
    };
    output: {
      doc: ImageDocument;
      variables: string[];
      issues: {
        set: string;
        issue: string;
      }[];
    };
  };
  normalMapLayer: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      strength?: number | undefined;
    };
    output: ImageDocument;
  };
  pdfPresentation: {
    kind: 'mutation';
    input: {
      ids: string[];
    };
    output: {
      name: string;
      dataBase64: string;
    };
  };
  picturePackage: {
    kind: 'mutation';
    input: {
      id: string;
      sizes: {
        width: number;
        height: number;
        count: number;
      }[];
    };
    output: {
      name: string;
      pngBase64: string;
    };
  };
  playAction: {
    kind: 'mutation';
    input: {
      id: string;
      actionId: string;
      mode?: 'accelerated' | 'pause' | 'step-by-step' | undefined;
      pauseMs?: number | undefined;
      confirmStops?: boolean | undefined;
      useSampleSets?: boolean | undefined;
    };
    output: {
      log: string[];
      warnings: string[];
      stoppedAt?: string | undefined;
      doc: ImageDocument;
    };
  };
  resetWorkspace: {
    kind: 'mutation';
    input: {
      workspaceId: string;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  runScript: {
    kind: 'mutation';
    input: {
      id: string;
      script: string;
    };
    output: {
      log: string[];
      operations: string[];
      doc: ImageDocument;
    };
  };
  saveAutomation: {
    kind: 'mutation';
    input: {
      id: string;
      automation: unknown;
    };
    output: ImageDocument;
  };
  saveWorkspace: {
    kind: 'mutation';
    input: {
      name: string;
      panels: string[];
      iconicPanels?: string[] | undefined;
      optionsBar?: boolean | undefined;
      toolbar?: 'double' | 'simplified' | 'single' | undefined;
      shortcut?: string | undefined;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  setActiveWorkspace: {
    kind: 'mutation';
    input: {
      workspaceId: string;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  setAudioTrack: {
    kind: 'mutation';
    input: {
      id: string;
      name?: string | undefined;
      volume?: number | undefined;
      fadeInSec?: number | undefined;
      fadeOutSec?: number | undefined;
      muted?: boolean | undefined;
      dataBase64?: string | undefined;
    };
    output: ImageDocument;
  };
  setWorkspaceFlags: {
    kind: 'mutation';
    input: {
      locked?: boolean | undefined;
      presentationMode?: boolean | undefined;
      touchWorkspace?: boolean | undefined;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  toggleWorkspacePanel: {
    kind: 'mutation';
    input: {
      workspaceId: string;
      panelId: string;
    };
    output: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
  };
  workspaceState: {
    kind: 'query';
    input: void;
    output: {
      state: import('@dockflow/lib/image/image-workspace/part-01').WorkspaceState;
      workspaces: import('@dockflow/lib/image/image-workspace/part-01').ImageWorkspace[];
      active: import('@dockflow/lib/image/image-workspace/part-01').ImageWorkspace;
      panels: import('@dockflow/lib/image/image-workspace/part-01').ImagePanelInfo[];
      menus: readonly [
        'File',
        'Edit',
        'Image',
        'Layer',
        'Type',
        'Select',
        'Filter',
        '3D',
        'View',
        'Window',
        'Help',
      ];
      shortcutConflicts: {
        key: string;
        commands: string[];
      }[];
      preferenceDiffs: {
        category: string;
        key: string;
        value: import('@dockflow/lib/image/image-workspace/part-01').PrefValue;
      }[];
    };
  };
}

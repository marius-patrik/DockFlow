/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type { ImageDocument } from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart05 {
  addFrame: {
    kind: 'mutation';
    input: {
      id: string;
      duplicateIndex?: number | undefined;
    };
    output: ImageDocument;
  };
  addVideoClip: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      name?: string | undefined;
      startSec?: number | undefined;
      durationSec?: number | undefined;
      sourceFps?: number | undefined;
    };
    output: ImageDocument;
  };
  applyFrame: {
    kind: 'mutation';
    input: {
      id: string;
      index: number;
    };
    output: ImageDocument;
  };
  createFrameAnimation: {
    kind: 'mutation';
    input: {
      id: string;
      fromLayers?: boolean | undefined;
      delayMs?: number | undefined;
    };
    output: ImageDocument;
  };
  deleteFrame: {
    kind: 'mutation';
    input: {
      id: string;
      index: number;
    };
    output: ImageDocument;
  };
  flattenFramesIntoLayers: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  framePreview: {
    kind: 'query';
    input: {
      id: string;
      index: number;
    };
    output: {
      pngBase64: string;
      onion: {
        index: number;
        opacity: number;
        pngBase64: string;
      }[];
    };
  };
  optimizeAnimation: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  removeClip: {
    kind: 'mutation';
    input: {
      id: string;
      clipId: string;
      mode: 'extract' | 'lift';
    };
    output: ImageDocument;
  };
  reverseFrames: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  setFrameDelay: {
    kind: 'mutation';
    input: {
      id: string;
      index?: number | undefined;
      delayMs: number;
    };
    output: ImageDocument;
  };
  setKeyframe: {
    kind: 'mutation';
    input: {
      id: string;
      clipId: string;
      property:
        | 'filterAmount'
        | 'maskX'
        | 'maskY'
        | 'opacity'
        | 'positionX'
        | 'positionY'
        | 'styleOpacity';
      timeSec: number;
      value: number;
      interpolation?: 'hold' | 'linear' | undefined;
    };
    output: ImageDocument;
  };
  setTimeline: {
    kind: 'mutation';
    input: {
      id: string;
      kind?: 'frames' | 'video' | undefined;
      fps?: number | undefined;
      loopCount?: number | undefined;
      workArea?:
        | {
            startFrame: number;
            endFrame: number;
          }
        | null
        | undefined;
      onionSkin?:
        | {
            enabled: boolean;
            before: number;
            after: number;
            opacity: number;
          }
        | undefined;
    };
    output: ImageDocument;
  };
  splitClipAt: {
    kind: 'mutation';
    input: {
      id: string;
      clipId: string;
      atSec: number;
    };
    output: ImageDocument;
  };
  timelineState: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      timeline: import('@dockflow/lib/image/image-timeline').ImageTimeline;
      durationMs: number;
      durationSec: number;
      cinemagraph: {
        animated: string[];
        frozen: string[];
      };
      variables: import('@dockflow/lib/image/image-timeline').ImageVariable[];
      dataSets: import('@dockflow/lib/image/image-timeline').DataSet[];
      dataSetIssues: {
        set: string;
        issue: string;
      }[];
    };
  };
  tweenFrames: {
    kind: 'mutation';
    input: {
      id: string;
      fromIndex: number;
      steps: number;
      position?: boolean | undefined;
      opacity?: boolean | undefined;
      effects?: boolean | undefined;
    };
    output: ImageDocument;
  };
  windowLevel: {
    kind: 'mutation';
    input: {
      id: string;
      mode?: 'asinh' | 'histogram-equalize' | 'log' | 'sqrt' | 'window' | undefined;
      center?: number | undefined;
      width?: number | undefined;
      invert?: boolean | undefined;
    };
    output: ImageDocument;
  };
}

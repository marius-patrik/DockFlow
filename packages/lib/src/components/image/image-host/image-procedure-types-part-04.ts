/** Image server procedure input/output types (issue #319):
 * projected from the server image router declaration so the
 * plugin host contract cannot drift from the procedures the
 * client registers; registration assignability is the gate. */
import type { ImageDocument } from '@dockflow/lib/components/image/image-host/image-server-types';

export interface ImageProcedureTypesPart04 {
  addColorSampler: {
    kind: 'mutation';
    input: {
      id: string;
      x: number;
      y: number;
      size?: number | undefined;
    };
    output: ImageDocument;
  };
  addCountMark: {
    kind: 'mutation';
    input: {
      id: string;
      groupId: string;
      x: number;
      y: number;
    };
    output: ImageDocument;
  };
  clearMeasurements: {
    kind: 'mutation';
    input: {
      id: string;
    };
    output: ImageDocument;
  };
  createCountGroup: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      color: {
        r: number;
        g: number;
        b: number;
      };
    };
    output: ImageDocument;
  };
  createSnapshot: {
    kind: 'mutation';
    input: {
      id: string;
      name: string;
      kind?: 'full' | 'layer' | 'merged' | undefined;
      layerId?: string | undefined;
    };
    output: ImageDocument;
  };
  deleteColorSampler: {
    kind: 'mutation';
    input: {
      id: string;
      samplerId: string;
    };
    output: ImageDocument;
  };
  deleteSnapshot: {
    kind: 'mutation';
    input: {
      id: string;
      snapshotId: string;
    };
    output: ImageDocument;
  };
  historyBrush: {
    kind: 'mutation';
    input: {
      id: string;
      layerId: string;
      snapshotId?: string | undefined;
      points: {
        x: number;
        y: number;
      }[];
      size?: number | undefined;
      hardness?: number | undefined;
      opacity?: number | undefined;
      mode?: 'art-history' | 'history' | undefined;
      seed?: number | undefined;
    };
    output: ImageDocument;
  };
  measureDistance: {
    kind: 'mutation';
    input: {
      id: string;
      a: {
        x: number;
        y: number;
      };
      b: {
        x: number;
        y: number;
      };
      label?: string | undefined;
    };
    output: {
      doc: ImageDocument;
      pixels: number;
      measurement?: import('@dockflow/lib/image/image-analysis').MeasurementEntry | undefined;
    };
  };
  measureSelection: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      areaPx: number;
      area: {
        logical: number;
        unit: string;
      };
      perimeterPx: number;
      perimeter: {
        logical: number;
        unit: string;
      };
      centroid: {
        x: number;
        y: number;
      };
      bounds: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      meanColor: {
        rgb: {
          r: number;
          g: number;
          b: number;
        };
        hex: string;
        cmyk: {
          c: number;
          m: number;
          y: number;
          k: number;
        };
        lab: {
          l: number;
          a: number;
          b: number;
        };
        hsb: {
          h: number;
          s: number;
          b: number;
        };
        grayscale: number;
      };
    } | null;
  };
  measurementLog: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      entries: import('@dockflow/lib/image/image-analysis').MeasurementEntry[];
      csv: string;
    };
  };
  recordSelectionMeasurement: {
    kind: 'mutation';
    input: {
      id: string;
      label?: string | undefined;
    };
    output: {
      doc: ImageDocument;
      measured: {
        areaPx: number;
        area: {
          logical: number;
          unit: string;
        };
        perimeterPx: number;
        perimeter: {
          logical: number;
          unit: string;
        };
        centroid: {
          x: number;
          y: number;
        };
        bounds: {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        meanColor: {
          rgb: {
            r: number;
            g: number;
            b: number;
          };
          hex: string;
          cmyk: {
            c: number;
            m: number;
            y: number;
            k: number;
          };
          lab: {
            l: number;
            a: number;
            b: number;
          };
          hsb: {
            h: number;
            s: number;
            b: number;
          };
          grayscale: number;
        };
      };
    };
  };
  restoreSnapshot: {
    kind: 'mutation';
    input: {
      id: string;
      snapshotId: string;
    };
    output: ImageDocument;
  };
  samplerReadouts: {
    kind: 'query';
    input: {
      id: string;
    };
    output: {
      rgb: {
        r: number;
        g: number;
        b: number;
      };
      hex: string;
      cmyk: {
        c: number;
        m: number;
        y: number;
        k: number;
      };
      lab: {
        l: number;
        a: number;
        b: number;
      };
      hsb: {
        h: number;
        s: number;
        b: number;
      };
      grayscale: number;
      id: string;
      x: number;
      y: number;
      size: number;
      alpha: number;
    }[];
  };
  setMeasurementScale: {
    kind: 'mutation';
    input: {
      id: string;
      scale: {
        pixels: number;
        logicalLength: number;
        unit: string;
      } | null;
    };
    output: ImageDocument;
  };
}

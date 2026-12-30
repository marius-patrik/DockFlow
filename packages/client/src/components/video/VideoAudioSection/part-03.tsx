import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { AudioLines } from 'lucide-react';
import { type RefObject, useEffect, useRef } from 'react';
import { type VisualisationMode } from '@/lib/video-audio';
import { spectrumBars } from '../../../lib/spectrum-bars';
import { vuLevel } from '../../../lib/vu-level';

export interface AnalyserGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  left: AnalyserNode;
  right: AnalyserNode;
}

// element's lifetime (panel remounts reuse it via the WeakMap).
export const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();

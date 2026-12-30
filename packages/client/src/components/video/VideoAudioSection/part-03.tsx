import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { AudioLines } from 'lucide-react';
import { type RefObject, useEffect, useRef } from 'react';
import { spectrumBars, type VisualisationMode, vuLevel } from '@/lib/video-audio';

export interface AnalyserGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  left: AnalyserNode;
  right: AnalyserNode;
}

// element's lifetime (panel remounts reuse it via the WeakMap).
export const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();

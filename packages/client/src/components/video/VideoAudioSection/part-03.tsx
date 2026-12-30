export interface AnalyserGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  left: AnalyserNode;
  right: AnalyserNode;
}

// element's lifetime (panel remounts reuse it via the WeakMap).
export const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();

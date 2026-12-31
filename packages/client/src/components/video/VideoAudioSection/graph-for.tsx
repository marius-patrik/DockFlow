import { type AnalyserGraph, graphs } from './part-03';

export function graphFor(element: HTMLMediaElement): AnalyserGraph {
  const existing = graphs.get(element);
  if (existing) return existing;
  const context = new AudioContext();
  const source = context.createMediaElementSource(element);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  const splitter = context.createChannelSplitter(2);
  const left = context.createAnalyser();
  const right = context.createAnalyser();
  left.fftSize = 1024;
  right.fftSize = 1024;
  source.connect(analyser);
  analyser.connect(context.destination);
  source.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);
  const graph = { context, analyser, left, right };
  graphs.set(element, graph);
  return graph;
}

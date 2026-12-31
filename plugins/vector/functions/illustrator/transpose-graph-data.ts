import type { GraphSpec } from './model';

export function transposeGraphData(spec: GraphSpec): GraphSpec {
  const series = spec.seriesNames.length;
  const data = Array.from({ length: series }, (_, s) => spec.data.map((row) => row[s] ?? 0));
  return { ...spec, data, categories: spec.seriesNames, seriesNames: spec.categories };
}

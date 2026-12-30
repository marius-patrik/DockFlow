import type { CadDesign } from '../cad-types';

export const CAD_VERSION_PREFIX = '__version__:';

export const SOURCES = ['save', 'manual', 'restore', 'branch', 'merge'] as const;

export interface CadFeatureDiffEntry {
  id: string;
  kind: string;
  name: string;
}

export interface CadDesignDiff {
  featuresAdded: CadFeatureDiffEntry[];
  featuresRemoved: CadFeatureDiffEntry[];
  featuresChanged: CadFeatureDiffEntry[];
  /** Geometry-diff highlight set: added + changed feature ids. */
  highlightedFeatureIds: string[];
  parametersAdded: Array<{ name: string; value: number }>;
  parametersRemoved: Array<{ name: string; value: number }>;
  parametersChanged: Array<{ name: string; from: number; to: number }>;
  componentsAdded: string[];
  componentsRemoved: string[];
  componentsChanged: string[];
  metaChanged: string[];
  featureKindDelta: Record<string, number>;
  identical: boolean;
}

export interface CadMergeConflict {
  kind: 'feature' | 'parameter' | 'key';
  id: string;
  detail: string;
  resolution: 'ours' | 'theirs' | 'unresolved';
}

export interface CadMergeResult {
  design: CadDesign;
  conflicts: CadMergeConflict[];
  applied: string[];
}

export type Resolution = 'ours' | 'theirs';

export interface CadReferenceStatus {
  definitionId: string;
  definitionName: string;
  designId: number;
  pinnedVersion: number | null;
  latestVersion: number | null;
  outOfDate: boolean;
}

export interface CadWhereUsedEntry {
  id: number;
  name: string;
  design: CadDesign;
}

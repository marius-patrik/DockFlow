import type {
  VideoPreferenceArea,
  VideoPreferenceValue,
  VideoPreferenceValues,
} from './video-preference-catalogue';

export interface VideoPreferenceDiffEntry {
  key: string;
  area: VideoPreferenceArea;
  label: string;
  value: VideoPreferenceValue;
  default: VideoPreferenceValue;
}

export interface VideoPreferencesExport {
  kind: 'dockflow-video-preferences';
  version: 1;
  exportedAt: string;
  /** Only non-default values travel; import re-applies over stock. */
  values: VideoPreferenceValues;
}

export interface VideoPreferencesImportResult {
  values: VideoPreferenceValues;
  applied: string[];
  rejected: string[];
}

export interface RadioStationInput {
  name: string;
  streamUrl: string;
  homepage?: string | undefined;
  favicon?: string;
  country?: string | undefined;
  language?: string | undefined;
  tags?: string;
  codec?: string;
  bitrate?: number;
  source?: 'custom' | 'radio-browser';
  externalId?: string;
}

export interface RadioDirectoryStation extends Required<Omit<RadioStationInput, 'source'>> {
  source: 'radio-browser';
  votes: number;
  clickCount: number;
  lastCheckOk: boolean;
}

export interface RadioSearchFilters {
  name?: string | undefined;
  country?: string | undefined;
  tag?: string | undefined;
  language?: string | undefined;
  limit?: number | undefined;
}

export interface SavedRadioStation {
  id: number;
  favourite: boolean;
  lastPlayedAt: Date | string | null;
  playCount: number;
  name: string;
}

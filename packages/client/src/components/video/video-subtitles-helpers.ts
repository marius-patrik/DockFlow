import type { SubtitlePreferences, SubtitleStyle } from '@/lib/video-subtitles';

export interface PanelSubtitleTrack {
  index: number;
  codec: string;
  language: string | null;
  title: string | null;
  isDefault?: boolean;
  isForced?: boolean;
  bitmap?: boolean;
  ass: boolean;
  vttUrl: string;
  assUrl: string | null;
}

export interface VideoSubtitlesSectionProps {
  currentPath: string;
  tracks: PanelSubtitleTrack[];
  subtitleIndex: number | null;
  secondaryIndex: number | null;
  onSelect: (track: PanelSubtitleTrack | null) => void;
  onSelectSecondary: (track: PanelSubtitleTrack | null) => void;
  onExternalVtt: (vtt: string, label: string) => void;
  style: SubtitleStyle;
  onStyle: (style: SubtitleStyle) => void;
  prefs: SubtitlePreferences;
  onPrefs: (prefs: SubtitlePreferences) => void;
}

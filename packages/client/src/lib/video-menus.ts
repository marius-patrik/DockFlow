/**
 * Video slice 30 (parity §33): VLC menu tree as data.
 * Every item names its sidebar section, omnibar/hotkey command id
 * (rebindable where a hotkey exists) and MCP procedure where one
 * exists — one catalogue projected to menu, omnibar and MCP.
 * Requirements evaluate against live pipeline state; a disabled
 * item always carries a plain reason.
 */

export type VideoMenuId =
  'media' | 'playback' | 'audio' | 'video' | 'subtitle' | 'tools' | 'view' | 'help';

export type MenuRequirement =
  | 'media'
  | 'playing'
  | 'audioTrack'
  | 'videoTrack'
  | 'subtitleTrack'
  | 'queue'
  | 'disc'
  | 'network';

export interface VideoMenuItem {
  id: string;
  menu: VideoMenuId;
  label: string;
  section: string;
  commandId: string;
  mcp: string | null;
  requires: MenuRequirement[];
}

export interface VideoMenuState {
  hasMedia: boolean;
  playing: boolean;
  audioTracks: number;
  videoTracks: number;
  subtitleTracks: number;
  queueLength: number;
  isDisc: boolean;
  isNetwork: boolean;
}

export const VIDEO_MENUS: Array<{ id: VideoMenuId; label: string }> = [
  { id: 'media', label: 'Media' },
  { id: 'playback', label: 'Playback' },
  { id: 'audio', label: 'Audio' },
  { id: 'video', label: 'Video' },
  { id: 'subtitle', label: 'Subtitle' },
  { id: 'tools', label: 'Tools' },
  { id: 'view', label: 'View' },
  { id: 'help', label: 'Help' },
];

const item = (
  menu: VideoMenuId,
  id: string,
  label: string,
  section: string,
  commandId: string,
  mcp: string | null,
  requires: MenuRequirement[] = [],
): VideoMenuItem => ({ id: `${menu}.${id}`, menu, label, section, commandId, mcp, requires });

export const VIDEO_MENU_ITEMS: VideoMenuItem[] = [
  item('media', 'openFile', 'Open file', 'open', 'video.openFile', 'video.probe'),
  item('media', 'openFolder', 'Open folder', 'library', 'video.openFolder', 'video.libraryScan'),
  item('media', 'openDisc', 'Open disc', 'disc', 'video.openDisc', 'video.discInspect'),
  item(
    'media',
    'openNetwork',
    'Open network stream',
    'network',
    'video.openNetwork',
    'video.networkProbe',
  ),
  item('media', 'openCapture', 'Open capture device', 'disc', 'video.openCapture', null),
  item('media', 'recent', 'Recent media', 'home', 'video.recent', 'video.homeRow'),
  item(
    'media',
    'savePlaylist',
    'Save playlist',
    'playlist',
    'video.savePlaylist',
    'video.playlistCreate',
    ['queue'],
  ),
  item('media', 'convert', 'Convert / Save', 'convert', 'video.convert', 'video.convert', [
    'media',
  ]),
  item('media', 'stream', 'Stream (sout)', 'convert', 'video.stream', 'video.soutStart', ['media']),
  item('media', 'quit', 'Close video panel', 'library', 'video.quit', null),

  item('playback', 'title', 'Title', 'disc', 'video.title', 'video.discInspect', ['disc']),
  item('playback', 'chapter', 'Chapter', 'watch', 'video.chapter', null, ['media']),
  item('playback', 'programme', 'Programme', 'network', 'video.programme', null, ['network']),
  item('playback', 'renderer', 'Renderer (cast)', 'cast', 'video.renderer', 'video.castCatalogue'),
  item('playback', 'speed', 'Speed', 'transport', 'video.speed', null, ['media']),
  item('playback', 'jump', 'Jump to time', 'transport', 'video.goToTime', null, ['media']),
  item('playback', 'abLoop', 'A–B loop', 'transport', 'video.abLoop', null, ['media']),
  item('playback', 'record', 'Record', 'disc', 'video.record', 'video.recordStart', ['media']),
  item('playback', 'playPause', 'Play / pause', 'transport', 'video.playPause', null, ['media']),

  item('audio', 'track', 'Audio track', 'audio', 'video.audioTrack', null, ['audioTrack']),
  item('audio', 'device', 'Audio device', 'audio', 'video.audioDevice', null),
  item(
    'audio',
    'channels',
    'Channels / stereo mode',
    'audio',
    'video.audioCatalogue',
    'video.audioCatalogue',
    ['audioTrack'],
  ),
  item('audio', 'visualisations', 'Visualisations', 'audio', 'video.visualisations', null, [
    'audioTrack',
  ]),
  item('audio', 'mute', 'Mute', 'transport', 'video.mute', null, ['media']),
  item('audio', 'volume', 'Volume', 'transport', 'video.volumeUp', null, ['media']),

  item('video', 'track', 'Video track', 'display', 'video.videoTrack', null, ['videoTrack']),
  item('video', 'fullscreen', 'Fullscreen', 'transport', 'video.fullscreen', null, ['media']),
  item('video', 'alwaysOnTop', 'Always on top', 'display', 'video.alwaysOnTop', null, ['media']),
  item('video', 'zoom', 'Zoom', 'display', 'video.zoom', null, ['videoTrack']),
  item('video', 'aspect', 'Aspect ratio', 'display', 'video.aspect', null, ['videoTrack']),
  item('video', 'crop', 'Crop', 'display', 'video.crop', null, ['videoTrack']),
  item('video', 'deinterlace', 'Deinterlace', 'display', 'video.deinterlace', null, ['videoTrack']),
  item('video', 'snapshot', 'Take snapshot', 'snapshot', 'video.snapshot', 'video.snapshot', [
    'videoTrack',
  ]),

  item('subtitle', 'track', 'Subtitle track', 'subtitles', 'video.subtitleTrack', null, [
    'subtitleTrack',
  ]),
  item('subtitle', 'addFile', 'Add subtitle file', 'subtitles', 'video.addSubtitle', null),
  item(
    'subtitle',
    'download',
    'Download subtitles',
    'subtitles',
    'video.downloadSubtitles',
    'video.subtitleSearch',
    ['media'],
  ),
  item('subtitle', 'sync', 'Synchronisation', 'subtitles', 'video.subtitleSync', null, [
    'subtitleTrack',
  ]),
  item('subtitle', 'fontSize', 'Font size', 'subtitles', 'video.subtitleFontSize', null),
  item('subtitle', 'position', 'Position', 'subtitles', 'video.subtitlePosition', null),

  item('tools', 'effects', 'Effects and filters', 'display', 'video.effects', null, ['media']),
  item('tools', 'adjustments', 'Adjustments', 'display', 'video.adjustments', null, ['videoTrack']),
  item('tools', 'mediaInfo', 'Media information', 'metadata', 'video.mediaInfo', 'video.probe', [
    'media',
  ]),
  item('tools', 'codecInfo', 'Codec information', 'metadata', 'video.codecInfo', 'video.probe', [
    'media',
  ]),
  item('tools', 'preferences', 'Preferences', 'preferences', 'video.preferences', null),
  item(
    'tools',
    'customiseInterface',
    'Customise interface',
    'interface',
    'video.customiseInterface',
    null,
  ),
  item(
    'tools',
    'extensions',
    'Extensions',
    'extensions',
    'video.extensions',
    'video.extensionCatalogue',
  ),

  item('view', 'playlist', 'Playlist', 'playlist', 'video.viewPlaylist', 'video.playlists'),
  item('view', 'library', 'Library', 'library', 'video.viewLibrary', 'video.library'),
  item('view', 'minimal', 'Minimal interface', 'interface', 'video.minimal', null),
  item(
    'view',
    'advancedControls',
    'Advanced controls',
    'interface',
    'video.advancedControls',
    null,
  ),
  item('view', 'statusBar', 'Status bar', 'interface', 'video.statusBar', null),
  item('view', 'osd', 'On-screen display', 'interface', 'video.osd', null),
  item('view', 'dockedPanels', 'Docked panels', 'interface', 'video.dockedPanels', null),

  item(
    'help',
    'shortcuts',
    'Keyboard shortcuts',
    'hotkeys',
    'video.shortcuts',
    'video.hotkeyCatalogue',
  ),
  item(
    'help',
    'about',
    'About / version',
    'hardLimits',
    'video.about',
    'video.hardLimitsCatalogue',
  ),
  item(
    'help',
    'updateStatus',
    'Update status',
    'pipeline',
    'video.updateStatus',
    'video.pipelineCatalogue',
  ),
  item(
    'help',
    'diagnostics',
    'Diagnostics export',
    'performance',
    'video.diagnostics',
    'video.performanceStatus',
  ),
];

const REASON: Record<MenuRequirement, string> = {
  media: 'Open media first',
  playing: 'Start playback first',
  audioTrack: 'No audio track in current media',
  videoTrack: 'No video track in current media',
  subtitleTrack: 'No subtitle track loaded',
  queue: 'Queue is empty',
  disc: 'Current media is not a disc',
  network: 'Current media is not a network stream',
};

function met(requirement: MenuRequirement, state: VideoMenuState): boolean {
  switch (requirement) {
    case 'media':
      return state.hasMedia;
    case 'playing':
      return state.playing;
    case 'audioTrack':
      return state.hasMedia && state.audioTracks > 0;
    case 'videoTrack':
      return state.hasMedia && state.videoTracks > 0;
    case 'subtitleTrack':
      return state.hasMedia && state.subtitleTracks > 0;
    case 'queue':
      return state.queueLength > 0;
    case 'disc':
      return state.hasMedia && state.isDisc;
    case 'network':
      return state.hasMedia && state.isNetwork;
  }
}

export interface EvaluatedMenuItem extends VideoMenuItem {
  enabled: boolean;
  disabledReason: string | null;
}

export function normaliseMenuState(
  input: Partial<VideoMenuState> | null | undefined,
): VideoMenuState {
  const count = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return {
    hasMedia: input?.hasMedia === true,
    playing: input?.playing === true,
    audioTracks: count(input?.audioTracks),
    videoTracks: count(input?.videoTracks),
    subtitleTracks: count(input?.subtitleTracks),
    queueLength: count(input?.queueLength),
    isDisc: input?.isDisc === true,
    isNetwork: input?.isNetwork === true,
  };
}

export function evaluateMenus(
  state: Partial<VideoMenuState> | null | undefined,
): EvaluatedMenuItem[] {
  const normalised = normaliseMenuState(state);
  return VIDEO_MENU_ITEMS.map((menuItem) => {
    const unmet = menuItem.requires.find((requirement) => !met(requirement, normalised));
    return {
      ...menuItem,
      enabled: unmet === undefined,
      disabledReason: unmet === undefined ? null : REASON[unmet],
    };
  });
}

export function searchMenuItems(query: string): VideoMenuItem[] {
  const folded = query.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (!folded) return VIDEO_MENU_ITEMS;
  return VIDEO_MENU_ITEMS.filter((menuItem) =>
    `${menuItem.menu} ${menuItem.label} ${menuItem.commandId}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .includes(folded),
  );
}

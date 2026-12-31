/**
 * Video slice 30 (parity §33): VLC menu tree as data.
 * Every item names its sidebar section, command id (registered by
 * the Video panel: palette + omnibar + rebindable keybinding, #1819)
 * and MCP procedure where one exists — one catalogue projected to
 * menu, omnibar and MCP.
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

/** Window event a menu command dispatches to reveal its sidebar
 * section (detail: { section }). The sidebar unhides a docked-off
 * section, scrolls it into view and focuses it. */
export const VIDEO_MENU_REVEAL_EVENT = 'dockflow:video-reveal-section';

/** Menu commands that run a playback/display dispatcher action
 * directly instead of revealing their section. Every other menu
 * command reveals the section that owns its controls; the seven
 * commands that already exist as hotkeys (playPause, fullscreen,
 * goToTime, abLoop, mute, volumeUp, snapshot) keep that registration
 * and are not re-registered. */
export const VIDEO_MENU_COMMAND_ACTIONS: Record<string, string> = {
  'video.record': 'record-toggle',
  'video.audioTrack': 'audio-cycle',
  'video.subtitleTrack': 'subtitle-cycle',
  'video.zoom': 'zoom-cycle',
  'video.aspect': 'aspect-cycle',
  'video.crop': 'crop-cycle',
  'video.deinterlace': 'deinterlace-cycle',
};

export type VideoMenuCommandPlan =
  { kind: 'action'; action: string } | { kind: 'reveal'; section: string } | { kind: 'close' };

/** What running a menu item's command does (#1819: every menu item is
 * a real command, never a dead row). */
export function videoMenuCommandPlan(menuItem: VideoMenuItem): VideoMenuCommandPlan {
  if (menuItem.commandId === 'video.quit') return { kind: 'close' };
  const action = VIDEO_MENU_COMMAND_ACTIONS[menuItem.commandId];
  if (action) return { kind: 'action', action };
  return { kind: 'reveal', section: menuItem.section };
}

export const REASON: Record<MenuRequirement, string> = {
  media: 'Open media first',
  playing: 'Start playback first',
  audioTrack: 'No audio track in current media',
  videoTrack: 'No video track in current media',
  subtitleTrack: 'No subtitle track loaded',
  queue: 'Queue is empty',
  disc: 'Current media is not a disc',
  network: 'Current media is not a network stream',
};
export interface EvaluatedMenuItem extends VideoMenuItem {
  enabled: boolean;
  disabledReason: string | null;
}

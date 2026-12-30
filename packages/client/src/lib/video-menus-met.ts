import type { MenuRequirement, VideoMenuState } from './video-menus';

export function met(requirement: MenuRequirement, state: VideoMenuState): boolean {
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

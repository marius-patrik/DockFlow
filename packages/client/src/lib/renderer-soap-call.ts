import { formatRelTime } from './format-rel-time';
import { AV_TRANSPORT_SERVICE, RENDERING_CONTROL_SERVICE, type RendererAction } from './video-cast';

export function rendererSoapCall(
  action: Exclude<RendererAction, 'status'>,
  options: { seekSec?: number; volume?: number } = {},
): { serviceType: string; action: string; args: Record<string, string | number> } {
  switch (action) {
    case 'play':
      return {
        serviceType: AV_TRANSPORT_SERVICE,
        action: 'Play',
        args: { InstanceID: 0, Speed: 1 },
      };
    case 'pause':
      return { serviceType: AV_TRANSPORT_SERVICE, action: 'Pause', args: { InstanceID: 0 } };
    case 'stop':
      return { serviceType: AV_TRANSPORT_SERVICE, action: 'Stop', args: { InstanceID: 0 } };
    case 'seek':
      return {
        serviceType: AV_TRANSPORT_SERVICE,
        action: 'Seek',
        args: { InstanceID: 0, Unit: 'REL_TIME', Target: formatRelTime(options.seekSec ?? 0) },
      };
    case 'volume':
      return {
        serviceType: RENDERING_CONTROL_SERVICE,
        action: 'SetVolume',
        args: {
          InstanceID: 0,
          Channel: 'Master',
          DesiredVolume: Math.min(100, Math.max(0, Math.round(options.volume ?? 50))),
        },
      };
    case 'mute':
    case 'unmute':
      return {
        serviceType: RENDERING_CONTROL_SERVICE,
        action: 'SetMute',
        args: { InstanceID: 0, Channel: 'Master', DesiredMute: action === 'mute' ? 1 : 0 },
      };
  }
}

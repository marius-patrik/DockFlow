import type { CaptureKind, CapturePlatform } from './video-disc';

/** Device strings reach ffmpeg argv; keep them to known shapes. */
export function validateCaptureDevice(
  kind: CaptureKind,
  platform: CapturePlatform,
  device: string,
): string | null {
  if (kind === 'screen') {
    if (platform === 'linux')
      return /^:\d+(\.\d+)?(\+\d+,\d+)?$/.test(device) ? null : 'X11 display like :0.0';
    return device === '' || /^[\w .:-]{1,64}$/.test(device) ? null : 'screen device name';
  }
  if (platform === 'linux' && kind === 'camera')
    return /^\/dev\/video\d+$/.test(device) ? null : 'V4L2 device like /dev/video0';
  if (platform === 'linux' && kind === 'microphone')
    return /^(default|hw:\d+(,\d+)?|plughw:\d+(,\d+)?)$/.test(device)
      ? null
      : 'ALSA device like default or hw:0';
  return /^[\w .:/-]{1,96}$/.test(device) ? null : 'device name';
}

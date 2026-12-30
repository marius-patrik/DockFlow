import { type EncoderEntry, VIDEO_ENCODERS } from './video-encoding';

export function encoderByFfmpeg(name: string | null): EncoderEntry | null {
  return VIDEO_ENCODERS.find((e) => e.ffmpeg === name) ?? null;
}

/**
 * Dialogue enhancement audio filter: centre-channel emphasis for
 * surround (pan), speech-band EQ + gentle compression for any layout.
 * Returned as an ffmpeg -af chain; the panel applies it by reopening
 * with the server filter, agents via convert profiles.
 */
export function dialogueEnhanceFilter(channels: number | null): string {
  const speechEq =
    'highpass=f=90,equalizer=f=300:width_type=o:width=1:g=-3,equalizer=f=2500:width_type=o:width=1.5:g=4,equalizer=f=6000:width_type=o:width=1:g=2,acompressor=threshold=-18dB:ratio=3:attack=10:release=200';
  if (channels !== null && channels >= 6)
    return `pan=stereo|c0=0.6*c0+1.4*c2+0.4*c4|c1=0.6*c1+1.4*c2+0.4*c5,${speechEq}`;
  return speechEq;
}

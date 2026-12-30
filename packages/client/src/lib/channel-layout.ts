/** Channel layout naming + stereo-downmix decision. */
export function channelLayout(channels: number | null | undefined): {
  label: string;
  downmixToStereo: boolean;
} {
  switch (channels) {
    case 1:
      return { label: 'Mono', downmixToStereo: false };
    case 2:
      return { label: 'Stereo', downmixToStereo: false };
    case 6:
      return { label: '5.1', downmixToStereo: true };
    case 8:
      return { label: '7.1', downmixToStereo: true };
    default:
      return {
        label: channels && channels > 0 ? `${channels} channels` : 'Unknown channels',
        downmixToStereo: Boolean(channels && channels > 2),
      };
  }
}

import { transcodeProfile } from '@dockflow/lib/music/transcode-profile';

/** Network-aware profile choice (Network Information API inputs). */
export function adaptiveProfile(input: {
  effectiveType?: string | null | undefined;
  saveData?: boolean | null | undefined;
  downlinkMbps?: number | null | undefined;
  preferred?: string | null | undefined;
}): { profileId: string; reason: string } {
  const preferred =
    input.preferred && transcodeProfile(input.preferred) ? input.preferred : 'original';
  if (input.saveData) return { profileId: 'opus-96', reason: 'Data saver is on.' };
  const type = input.effectiveType?.toLowerCase() ?? '';
  if (type === 'slow-2g' || type === '2g') {
    return { profileId: 'opus-96', reason: `Connection is ${type}.` };
  }
  if (type === '3g') return { profileId: 'opus-128', reason: 'Connection is 3g.' };
  const downlink = input.downlinkMbps;
  if (typeof downlink === 'number' && Number.isFinite(downlink) && downlink > 0) {
    if (downlink < 0.5) return { profileId: 'opus-96', reason: `Downlink ~${downlink} Mbps.` };
    if (downlink < 1.5) return { profileId: 'opus-192', reason: `Downlink ~${downlink} Mbps.` };
  }
  return { profileId: preferred, reason: 'Connection can carry the preferred quality.' };
}

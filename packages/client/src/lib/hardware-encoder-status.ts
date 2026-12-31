import { type HardwareEncoderFamily, HW_FAMILIES } from './video-sout';

export function hardwareEncoderStatus(
  encodersText: string | null,
  devicePresent: boolean,
): HardwareEncoderFamily[] {
  // Null encoders text means ffmpeg itself is absent on this host: a
  // capability state the catalogue reports plainly, never a server
  // fault (the Video panel queries this on mount, so a host without
  // ffmpeg must still render).
  if (encodersText === null) {
    return HW_FAMILIES.map((family) => ({
      id: family.id,
      label: family.label,
      compiled: [],
      usable: false,
      status: 'ffmpeg is not installed on this server',
    }));
  }
  const names = new Set<string>();
  for (const line of encodersText.split('\n')) {
    const match = /^\s*[VAS.][A-Z.]{5}\s+(\S+)\s/.exec(line);
    if (match) names.add(match[1]!);
  }
  return HW_FAMILIES.map((family) => {
    const compiled = [...names].filter((name) => name.endsWith(family.suffix)).sort();
    const usable = compiled.length > 0 && devicePresent;
    return {
      id: family.id,
      label: family.label,
      compiled,
      usable,
      status:
        compiled.length === 0
          ? 'not compiled into this ffmpeg'
          : usable
            ? 'compiled and a GPU device is present'
            : 'compiled, but no GPU device on this host — software encoders are used',
    };
  });
}

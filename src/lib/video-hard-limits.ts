/**
 * Video slice 27 (parity §30): hard limits stated in-app.
 * Pure catalogue + probe assessment — every platform/proprietary
 * limit is stated plainly with web vs Tauri behaviour and a
 * workaround where one exists, instead of failing silently.
 * Panel, server procedures (auto-MCP) and tests read from here.
 */

export type HardLimitStatus = 'supported' | 'partial' | 'unavailable' | 'platform-dependent';

export interface HardLimitEntry {
  id: string;
  title: string;
  status: HardLimitStatus;
  statement: string;
  web: string;
  tauri: string;
  workaround: string | null;
}

export const VIDEO_HARD_LIMITS: HardLimitEntry[] = [
  {
    id: 'drm-eme',
    title: 'DRM content (Widevine / FairPlay / PlayReady)',
    status: 'platform-dependent',
    statement:
      'Encrypted streams play only through the browser EME path with a licence server; Dockflow never decrypts DRM itself.',
    web: 'EME key systems the browser exposes are probed live below; playback needs a licence URL from the provider.',
    tauri:
      'The desktop webview exposes the platform key system (FairPlay on macOS, PlayReady/Widevine on Windows) when the OS provides it.',
    workaround: 'Open the provider page in the Browser tab, or use a DRM-free copy.',
  },
  {
    id: 'dolby-dtsx',
    title: 'Dolby Vision / Atmos / DTS:X proprietary decode',
    status: 'partial',
    statement:
      'Base-layer video and core audio decode; proprietary enhancement layers (Dolby Vision RPU, Atmos objects, DTS:X) are not decoded.',
    web: 'Browser decoders handle the compatible base layer; HDR10 static metadata is honoured where the display path allows.',
    tauri:
      'Same base-layer behaviour; native passthrough to an AVR is a desktop-shell capability, not the webview.',
    workaround:
      'Transcode on the server to HDR10 + 5.1/7.1 channel audio for full in-app playback.',
  },
  {
    id: 'bluray-bdj-aacs',
    title: 'Blu-ray BD-J menus + AACS keys',
    status: 'unavailable',
    statement:
      'BD-J interactive menus do not run and AACS-encrypted discs are not decrypted; unencrypted BDMV titles and playlists play.',
    web: 'No disc-drive access from the browser; open a ripped BDMV folder or ISO contents instead.',
    tauri: 'A mounted disc folder can be opened; BD-J/AACS limits are identical.',
    workaround: 'Rip with your own tools to MKV/BDMV without encryption, then open the folder.',
  },
  {
    id: 'dvd-css-region',
    title: 'DVD CSS / region coding',
    status: 'unavailable',
    statement:
      'CSS-encrypted DVDs are not decrypted and region codes are not bypassed; unencrypted VIDEO_TS structures play with menus.',
    web: 'No disc-drive access from the browser; open a VIDEO_TS folder.',
    tauri: 'A mounted disc folder can be opened; CSS/region limits are identical.',
    workaround: 'Use an unencrypted backup of a disc you own.',
  },
  {
    id: 'hardware-codecs',
    title: 'Hardware decode / encode availability',
    status: 'platform-dependent',
    statement:
      'Hardware decode depends on the browser/OS codec stack and is probed live below; server transcode uses software encoders unless a GPU encoder is present on the host.',
    web: 'MediaCapabilities reports per-codec support and power efficiency for this browser.',
    tauri:
      'The webview inherits the OS media stack (VideoToolbox on macOS, Media Foundation on Windows).',
    workaround: 'Server transcode ladder covers codecs the client cannot decode in hardware.',
  },
  {
    id: 'bitstream-passthrough',
    title: 'Bitstream audio passthrough',
    status: 'unavailable',
    statement:
      'The browser audio path decodes to PCM; TrueHD/DTS-HD bitstreams are not passed through to an AVR from the web client.',
    web: 'Audio is decoded and mixed by the browser; channel count follows the output device.',
    tauri:
      'Passthrough needs a native audio path in the desktop shell; the webview behaves like the browser.',
    workaround: 'Server converts lossless audio to multichannel FLAC/PCM-quality AAC for playback.',
  },
  {
    id: 'codec-patents',
    title: 'Codec patent / licence status (H.264 / HEVC / AAC)',
    status: 'partial',
    statement:
      'Dockflow ships no patented codec binaries; encoding/decoding uses the host ffmpeg build and the browser/OS decoders, whose licences are theirs.',
    web: 'Browser-bundled decoders carry their own licences.',
    tauri: 'OS media stack licences apply; no codec binaries are bundled with Dockflow.',
    workaround: 'Prefer AV1/VP9 + Opus output profiles for a fully royalty-free pipeline.',
  },
  {
    id: 'capture-disc-access',
    title: 'Capture devices + disc drives (web vs Tauri)',
    status: 'platform-dependent',
    statement:
      'Cameras/microphones need browser permission; capture cards and optical drives are not directly accessible from the web client.',
    web: 'getUserMedia covers camera/mic/screen with permission; no raw capture-card or disc-drive access.',
    tauri: 'The desktop shell can bridge native capture/disc access; the webview alone cannot.',
    workaround: 'Record with OBS/native tools to a file or stream URL, then open it in Video.',
  },
];

export interface HardLimitProbe {
  shell?: 'web' | 'tauri' | 'unknown';
  emeKeySystems?: string[];
  hardwareDecode?: Record<string, boolean>;
  bitstreamPassthrough?: boolean;
}

export interface HardLimitVerdict {
  id: string;
  status: HardLimitStatus;
  live: string;
}

/** Fold a client capability probe into per-entry live verdicts.
 * Absent probe fields stay honestly unknown — never guessed. */
export function assessHardLimits(probe: HardLimitProbe): HardLimitVerdict[] {
  const shell = probe.shell ?? 'unknown';
  const eme = (probe.emeKeySystems ?? []).map((entry) => entry.toLowerCase());
  const decode = probe.hardwareDecode ?? {};
  return VIDEO_HARD_LIMITS.map((entry) => {
    let live: string;
    switch (entry.id) {
      case 'drm-eme':
        live =
          eme.length > 0
            ? `This client exposes EME: ${eme.join(', ')}.`
            : 'No EME key system detected in this client (or probe unavailable).';
        break;
      case 'hardware-codecs': {
        const known = Object.entries(decode);
        live =
          known.length > 0
            ? known
                .map(([codec, ok]) => `${codec}: ${ok ? 'hardware' : 'software/unsupported'}`)
                .join(' · ')
            : 'Hardware decode probe unavailable in this client.';
        break;
      }
      case 'bitstream-passthrough':
        live =
          probe.bitstreamPassthrough === true
            ? 'This client reports bitstream passthrough.'
            : 'This client decodes audio to PCM (no bitstream passthrough).';
        break;
      case 'capture-disc-access':
        live =
          shell === 'tauri'
            ? 'Desktop shell: native capture/disc bridging is possible.'
            : shell === 'web'
              ? 'Web client: camera/mic via permission only.'
              : 'Shell kind unknown; web limits assumed.';
        break;
      default:
        live = shell === 'tauri' ? entry.tauri : entry.web;
    }
    return { id: entry.id, status: entry.status, live };
  });
}

/**
 * Video containers & formats engine (VLC parity §2, slice 37): the
 * single catalogue of every container family the player opens, plus
 * pure classification/planning decisions. ffprobe sniffing wins over
 * the file extension; the server pipeline still makes the final
 * direct/remux/audio-transcode/transcode codec decision. No DOM, no
 * filesystem: unit-tested, shared by server procedures and the
 * Containers sidebar section.
 */

export type ContainerKind =
  | 'av'
  | 'audio-only'
  | 'animated-image'
  | 'image-sequence'
  | 'playlist'
  | 'adaptive'
  | 'archive'
  | 'disc'
  | 'status';

export type ContainerStatus = 'playable' | 'partial' | 'status-only';

export interface ContainerEntry {
  id: string;
  label: string;
  extensions: string[];
  /** ffprobe `format_name` tokens that identify this family. */
  probeFormats: string[];
  kind: ContainerKind;
  status: ContainerStatus;
  note: string;
}

const entry = (
  id: string,
  label: string,
  extensions: string[],
  probeFormats: string[],
  kind: ContainerKind,
  status: ContainerStatus,
  note: string,
): ContainerEntry => ({ id, label, extensions, probeFormats, kind, status, note });

export const VIDEO_CONTAINERS: ContainerEntry[] = [
  entry(
    'iso-bmff',
    'MP4 / M4V / MOV (ISO BMFF)',
    ['mp4', 'm4v', 'mov', 'qt'],
    ['mov', 'mp4', 'm4a', 'mj2'],
    'av',
    'playable',
    'Fragmented MP4 and faststart play direct; moov-at-end remuxes to faststart HLS.',
  ),
  entry(
    'matroska',
    'Matroska MKV / MKA / MKS',
    ['mkv', 'mka', 'mks', 'mk3d'],
    ['matroska'],
    'av',
    'playable',
    'Multiple audio/subtitle tracks, chapters and attachments; remux or transcode server-side.',
  ),
  entry(
    'webm',
    'WebM',
    ['webm'],
    ['webm'],
    'av',
    'playable',
    'VP8/VP9/AV1 + Opus/Vorbis; direct when the client decodes the codecs.',
  ),
  entry(
    'avi',
    'AVI',
    ['avi'],
    ['avi'],
    'av',
    'playable',
    'Legacy codecs transcode server-side; a broken index is rebuilt during remux.',
  ),
  entry(
    'mpeg-ts',
    'MPEG-TS / M2TS / MTS',
    ['ts', 'm2ts', 'mts', 'm2t'],
    ['mpegts'],
    'av',
    'playable',
    'Broadcast transport streams remux/transcode; timestamp discontinuities recover via genpts.',
  ),
  entry(
    'mpeg-ps',
    'MPEG-PS / VOB / MPG',
    ['mpg', 'mpeg', 'vob', 'ps', 'm2v'],
    ['mpeg', 'mpegvideo'],
    'av',
    'playable',
    'MPEG-1/2 program streams and DVD VOBs remux/transcode server-side.',
  ),
  entry(
    'flv',
    'FLV / F4V',
    ['flv', 'f4v'],
    ['flv'],
    'av',
    'playable',
    'Flash Video transcodes server-side; Sorenson/Screen Video codecs state their status (§3).',
  ),
  entry(
    'swf',
    'SWF (Flash movie)',
    ['swf'],
    ['swf'],
    'status',
    'status-only',
    'SWF is a vector/animation program, not a media container: export it to MP4/WebM first.',
  ),
  entry(
    'asf',
    'WMV / ASF / WTV / DVR-MS',
    ['wmv', 'asf', 'wtv', 'dvr-ms'],
    ['asf', 'wtv'],
    'av',
    'playable',
    'Windows Media and Windows TV recordings transcode server-side.',
  ),
  entry(
    'ogg',
    'Ogg / OGV / OGX / OGM',
    ['ogg', 'ogv', 'ogx', 'ogm'],
    ['ogg'],
    'av',
    'playable',
    'Theora/Vorbis/Opus/FLAC-in-Ogg remux or transcode server-side.',
  ),
  entry(
    'realmedia',
    'RealMedia RM / RMVB',
    ['rm', 'rmvb', 'ra'],
    ['rm'],
    'av',
    'playable',
    'RealVideo/RealAudio decode through the server ffmpeg pipeline where codecs exist.',
  ),
  entry(
    'broadcast',
    '3GP / GXF / MXF / DV',
    ['3gp', '3g2', 'gxf', 'mxf', 'dv'],
    ['3gp', '3g2', 'gxf', 'mxf', 'dv'],
    'av',
    'playable',
    'Mobile and broadcast containers (incl. DV tape captures) remux/transcode server-side.',
  ),
  entry(
    'raw',
    'Raw elementary streams',
    ['h264', '264', 'hevc', 'h265', '265', 'av1', 'obu'],
    ['h264', 'hevc', 'av1'],
    'av',
    'playable',
    'Headerless H.264/H.265/AV1 needs an assumed frame rate; timestamps are synthesised.',
  ),
  entry(
    'animated-image',
    'Animated GIF / WebP / APNG',
    ['gif', 'webp', 'apng'],
    ['gif', 'webp_pipe', 'apng'],
    'animated-image',
    'playable',
    'Plays as looping video with frame stepping through the transport.',
  ),
  entry(
    'image-sequence',
    'Image sequences',
    ['png', 'jpg', 'jpeg', 'tiff', 'tif', 'bmp'],
    ['image2', 'png_pipe', 'jpeg_pipe', 'tiff_pipe', 'bmp_pipe'],
    'image-sequence',
    'partial',
    'Numbered PNG/JPEG/TIFF frames plan at a chosen fps; session wiring is pending.',
  ),
  entry(
    'audio',
    'Audio-only files',
    ['mp3', 'flac', 'wav', 'm4a', 'aac', 'opus', 'alac', 'aif', 'aiff'],
    ['mp3', 'flac', 'wav', 'aac', 'aiff'],
    'audio-only',
    'playable',
    'Plays in the Video panel with visualisation/cover art (§12).',
  ),
  entry(
    'playlist',
    'Playlist containers',
    ['m3u', 'pls', 'xspf', 'asx', 'wpl', 'cue'],
    [],
    'playlist',
    'playable',
    'M3U, PLS, XSPF, ASX, WPL and cue sheets resolve into the play queue.',
  ),
  entry(
    'hls',
    'HLS',
    ['m3u8'],
    ['hls'],
    'adaptive',
    'playable',
    'Master + variant playlists, live and VOD, AES-128, fMP4/CMAF segments via Shaka.',
  ),
  entry(
    'dash',
    'DASH',
    ['mpd'],
    ['dash'],
    'adaptive',
    'playable',
    'MPD live and VOD with segment templates/timelines via Shaka.',
  ),
  entry(
    'smooth-streaming',
    'Smooth Streaming / MSS',
    ['ism', 'ismv', 'isma', 'ismc'],
    [],
    'status',
    'status-only',
    'Microsoft Smooth Streaming is not played directly: use the HLS/DASH rendition of the source.',
  ),
  entry(
    'torrent',
    'Torrent / magnet',
    ['torrent'],
    [],
    'status',
    'status-only',
    'Torrent/magnet streaming is not built in: download the media, then open the file or URL.',
  ),
  entry(
    'archive',
    'Archives (zip / rar / 7z)',
    ['zip', 'rar', '7z'],
    ['zip'],
    'archive',
    'partial',
    'Archives classify and list media entries; stream-from-archive playback is pending.',
  ),
  entry(
    'iso',
    'ISO disc images',
    ['iso', 'img'],
    ['iso9660'],
    'disc',
    'playable',
    'DVD/Blu-ray structure opens through the disc pipeline (§22).',
  ),
];

const byExtension = new Map<string, ContainerEntry>();
for (const container of VIDEO_CONTAINERS)
  for (const extension of container.extensions) byExtension.set(extension, container);

export function containerById(id: string): ContainerEntry | null {
  return VIDEO_CONTAINERS.find((container) => container.id === id) ?? null;
}

/** Lowercase extension without the dot, query/hash stripped; '' when none. */
export function extensionOf(name: string): string {
  const clean = name.trim().split(/[?#]/)[0] ?? '';
  const base = clean.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

function probeEntry(probeFormat: string, extension: string): ContainerEntry | null {
  const tokens = probeFormat
    .toLowerCase()
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;
  // ffprobe reports MKV and WebM alike as "matroska,webm": the
  // extension is the only disambiguator, and only towards WebM.
  if (tokens.includes('matroska') && tokens.includes('webm'))
    return containerById(extension === 'webm' ? 'webm' : 'matroska');
  // The ISO BMFF family reports "mov,mp4,m4a,3gp,3g2,mj2": only a
  // .3gp/.3g2 name makes it the broadcast family.
  if (tokens.includes('mov') && tokens.includes('mp4'))
    return containerById(extension === '3gp' || extension === '3g2' ? 'broadcast' : 'iso-bmff');
  for (const token of tokens) {
    const match = VIDEO_CONTAINERS.find((container) => container.probeFormats.includes(token));
    if (match) return match;
  }
  return null;
}

export interface ContainerClassification {
  entry: ContainerEntry | null;
  extension: string;
  matchedBy: 'probe' | 'extension' | 'scheme' | 'unknown';
  /** True when ffprobe sniffing overruled a different extension family. */
  sniffWins: boolean;
  note: string;
}

export function classifyContainer(input: {
  name: string;
  probeFormat?: string | null | undefined;
}): ContainerClassification {
  const name = input.name.trim();
  const extension = extensionOf(name);
  if (/^magnet:/i.test(name)) {
    return {
      entry: containerById('torrent'),
      extension,
      matchedBy: 'scheme',
      sniffWins: false,
      note: containerById('torrent')?.note ?? '',
    };
  }
  const extensionEntry = extension ? (byExtension.get(extension) ?? null) : null;
  const sniffed = input.probeFormat ? probeEntry(input.probeFormat, extension) : null;
  if (sniffed) {
    const sniffWins = extensionEntry !== null && extensionEntry.id !== sniffed.id;
    return {
      entry: sniffed,
      extension,
      matchedBy: 'probe',
      sniffWins,
      note: sniffWins
        ? `ffprobe sniffing (${input.probeFormat}) wins over the .${extension} extension.`
        : sniffed.note,
    };
  }
  if (extensionEntry)
    return {
      entry: extensionEntry,
      extension,
      matchedBy: 'extension',
      sniffWins: false,
      note: extensionEntry.note,
    };
  return {
    entry: null,
    extension,
    matchedBy: 'unknown',
    sniffWins: false,
    note: 'Unknown container: ffprobe sniffing decides before anything is refused.',
  };
}

export type ContainerAction =
  | 'direct'
  | 'remux'
  | 'transcode'
  | 'audio-only'
  | 'playlist'
  | 'adaptive'
  | 'extract'
  | 'disc'
  | 'status'
  | 'probe';

export interface ContainerPlan {
  entryId: string | null;
  label: string;
  kind: ContainerKind | 'unknown';
  status: ContainerStatus | 'unknown';
  action: ContainerAction;
  reason: string;
  repairs: string[];
  warnings: string[];
}

export function containerPlan(input: {
  name: string;
  probeFormat?: string | null | undefined;
  hasVideo?: boolean | undefined;
  hasAudio?: boolean | undefined;
  /** Client can decode this container + codecs as-is (capability probe). */
  clientDirect?: boolean | undefined;
  moovAtEnd?: boolean | undefined;
  fragmented?: boolean | undefined;
  indexBroken?: boolean | undefined;
  encrypted?: boolean | undefined;
}): ContainerPlan {
  const { entry } = classifyContainer(input);
  const repairs: string[] = [];
  const warnings: string[] = [];
  if (input.encrypted)
    warnings.push('Encrypted/password-protected container: playback needs the password (§1).');
  if (!entry)
    return {
      entryId: null,
      label: 'Unknown container',
      kind: 'unknown',
      status: 'unknown',
      action: 'probe',
      reason: 'ffprobe sniffing wins over extension; probe before refusing.',
      repairs,
      warnings,
    };
  const base = { entryId: entry.id, label: entry.label, kind: entry.kind, status: entry.status };
  if (entry.status === 'status-only')
    return { ...base, action: 'status', reason: entry.note, repairs, warnings };
  if (entry.kind === 'playlist')
    return {
      ...base,
      action: 'playlist',
      reason: 'Playlist container resolves into the play queue.',
      repairs,
      warnings,
    };
  if (entry.kind === 'adaptive')
    return {
      ...base,
      action: 'adaptive',
      reason: 'Adaptive manifest plays through Shaka with variant selection.',
      repairs,
      warnings,
    };
  if (entry.kind === 'archive')
    return {
      ...base,
      action: 'extract',
      reason: 'List media entries in the archive and open one; streaming is pending.',
      repairs,
      warnings,
    };
  if (entry.kind === 'disc')
    return {
      ...base,
      action: 'disc',
      reason: 'Disc image opens through the disc pipeline (§22).',
      repairs,
      warnings,
    };
  if (entry.kind === 'audio-only' || (input.hasVideo === false && input.hasAudio === true))
    return {
      ...base,
      action: 'audio-only',
      reason: 'Audio-only playback with visualisation/cover art (§12).',
      repairs,
      warnings,
    };
  if (entry.id === 'avi' && input.indexBroken)
    repairs.push('Rebuild the AVI index during remux (genpts + full scan).');
  if (entry.id === 'iso-bmff' && input.moovAtEnd)
    repairs.push('moov atom at end: remux to faststart/fragmented HLS before play.');
  if (entry.id === 'iso-bmff' && input.fragmented)
    warnings.push('Fragmented MP4: segments stream progressively, no faststart pass needed.');
  if (entry.id === 'raw')
    warnings.push('Raw elementary stream: frame rate is assumed and timestamps synthesised.');
  if (entry.kind === 'animated-image' || entry.kind === 'image-sequence')
    return {
      ...base,
      action: 'transcode',
      reason:
        entry.kind === 'animated-image'
          ? 'Animated image transcodes to looping video; frame step via transport.'
          : 'Image sequence encodes at the chosen fps (session wiring pending).',
      repairs,
      warnings,
    };
  if (input.clientDirect && (entry.id === 'iso-bmff' || entry.id === 'webm') && !input.moovAtEnd)
    return {
      ...base,
      action: 'direct',
      reason: 'Container and codecs are client-decodable; Range-served as-is.',
      repairs,
      warnings,
    };
  return {
    ...base,
    action: 'remux',
    reason:
      'Server pipeline: stream-copy to HLS fMP4 when codecs are client-decodable, ' +
      'otherwise transcode to the H.264/AAC ladder.',
    repairs,
    warnings,
  };
}

/* Image sequences ------------------------------------------------------- */

export interface ImageSequencePlan {
  ok: boolean;
  pattern: string | null;
  startNumber: number | null;
  frameCount: number;
  gaps: number[];
  duplicates: number[];
  fps: number;
  durationSec: number;
  error: string | null;
}

const SEQUENCE_NAME = /^(.*?)(\d+)(\.[a-z0-9]+)$/i;

export function imageSequencePlan(names: string[], fps?: number): ImageSequencePlan {
  const rate = Number.isFinite(fps) ? Math.min(120, Math.max(1, Math.round(fps as number))) : 24;
  const fail = (error: string): ImageSequencePlan => ({
    ok: false,
    pattern: null,
    startNumber: null,
    frameCount: 0,
    gaps: [],
    duplicates: [],
    fps: rate,
    durationSec: 0,
    error,
  });
  const frames = names
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const base = name.split(/[\\/]/).pop() ?? name;
      const match = base.match(SEQUENCE_NAME);
      return match
        ? {
            prefix: match[1] ?? '',
            digits: (match[2] ?? '').length,
            number: Number(match[2]),
            suffix: (match[3] ?? '').toLowerCase(),
          }
        : null;
    });
  if (frames.length < 2 || frames.some((frame) => frame === null))
    return fail('An image sequence needs at least two numbered frame files.');
  const parsed = frames as NonNullable<(typeof frames)[number]>[];
  const first = parsed[0] as (typeof parsed)[number];
  if (!parsed.every((frame) => frame.prefix === first.prefix && frame.suffix === first.suffix))
    return fail('All frames must share one prefix and extension.');
  const numbers = parsed.map((frame) => frame.number).sort((a, b) => a - b);
  const unique = [...new Set(numbers)];
  const duplicates = unique.filter(
    (number) => numbers.indexOf(number) !== numbers.lastIndexOf(number),
  );
  const gaps: number[] = [];
  for (let n = (unique[0] ?? 0) + 1; n < (unique[unique.length - 1] ?? 0); n++)
    if (!unique.includes(n)) gaps.push(n);
  return {
    ok: true,
    pattern: `${first.prefix}%0${first.digits}d${first.suffix}`,
    startNumber: unique[0] ?? null,
    frameCount: unique.length,
    gaps,
    duplicates,
    fps: rate,
    durationSec: Math.round((unique.length / rate) * 1000) / 1000,
    error: null,
  };
}

/* Animated images ------------------------------------------------------- */

export function animatedImagePlan(name: string, loopCount?: number) {
  const { entry } = classifyContainer({ name });
  const loops =
    loopCount === undefined || !Number.isFinite(loopCount)
      ? 0
      : Math.min(1000, Math.max(0, Math.floor(loopCount)));
  return {
    animated: entry?.id === 'animated-image',
    format: entry?.id === 'animated-image' ? extensionOf(name) : null,
    loopCount: loops,
    loopsForever: loops === 0,
    frameStep: true,
    note:
      entry?.id === 'animated-image'
        ? 'Loops as video; frame-by-frame stepping uses the transport.'
        : 'Not an animated GIF/WebP/APNG.',
  };
}

/* Catalogue summary ----------------------------------------------------- */

export function containersCatalogue() {
  const count = (status: ContainerStatus) =>
    VIDEO_CONTAINERS.filter((container) => container.status === status).length;
  return {
    containers: VIDEO_CONTAINERS,
    total: VIDEO_CONTAINERS.length,
    playable: count('playable'),
    partial: count('partial'),
    statusOnly: count('status-only'),
    extensions: VIDEO_CONTAINERS.flatMap((container) => container.extensions).sort(),
  };
}

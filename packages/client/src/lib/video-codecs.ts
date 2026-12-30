/**
 * Video codecs engine (VLC parity §3, slice 38): the single catalogue
 * of every video codec family the player decodes (direct in the
 * client where it can, otherwise by transparent server transcode),
 * plus pure classification/planning decisions over ffprobe stream
 * facts. No DOM, no filesystem: unit-tested, shared by server
 * procedures and the Codecs sidebar section. The server pipeline
 * still makes the final direct/remux/transcode decision; this engine
 * explains and predicts it per codec.
 */

export type CodecStatus = 'playable' | 'partial' | 'status-only';

/** How often a browser client decodes this codec without the server. */
export type ClientDirect = 'common' | 'sometimes' | 'never';

export interface VideoCodecEntry {
  id: string;
  label: string;
  /** ffprobe `codec_name` tokens that identify this family. */
  probeNames: string[];
  profiles: string[];
  bitDepths: number[];
  status: CodecStatus;
  clientDirect: ClientDirect;
  /** What the server transcodes to when the client cannot decode. */
  transcodeTarget: string;
  note: string;
}

const entry = (
  id: string,
  label: string,
  probeNames: string[],
  profiles: string[],
  bitDepths: number[],
  status: CodecStatus,
  clientDirect: ClientDirect,
  transcodeTarget: string,
  note: string,
): VideoCodecEntry => ({
  id,
  label,
  probeNames,
  profiles,
  bitDepths,
  status,
  clientDirect,
  transcodeTarget,
  note,
});

export const VIDEO_CODECS: VideoCodecEntry[] = [
  entry(
    'h264',
    'H.264 / AVC',
    ['h264'],
    ['Baseline', 'Main', 'High', 'High 10 (Hi10P)', 'High 4:2:2', 'High 4:4:4 Predictive'],
    [8, 10],
    'playable',
    'common',
    'H.264 High 8-bit',
    'All profiles/levels play: 8-bit direct in the client, Hi10P and 4:2:2/4:4:4 transcode server-side.',
  ),
  entry(
    'hevc',
    'H.265 / HEVC',
    ['hevc', 'h265'],
    ['Main', 'Main 10', 'Main 12', 'Main 4:2:2 10/12', 'Range Extensions'],
    [8, 10, 12],
    'playable',
    'sometimes',
    'H.264 High 8-bit (or HEVC where the client probes it)',
    'Direct only where the client probes HEVC decode; otherwise transparent server transcode.',
  ),
  entry(
    'av1',
    'AV1',
    ['av1'],
    ['Main', 'High', 'Professional'],
    [8, 10, 12],
    'playable',
    'sometimes',
    'H.264 High 8-bit',
    'Direct where the client probes AV1 (incl. 10-bit); otherwise server transcode.',
  ),
  entry(
    'vp9',
    'VP9',
    ['vp9'],
    ['Profile 0', 'Profile 1', 'Profile 2 (10/12-bit)', 'Profile 3'],
    [8, 10, 12],
    'playable',
    'common',
    'H.264 High 8-bit',
    'Profile 0 direct in most clients; profile 2/3 HDR and alpha variants plan per HDR/alpha rules.',
  ),
  entry(
    'vp8',
    'VP8',
    ['vp8'],
    ['Profile 0'],
    [8],
    'playable',
    'common',
    'H.264 High 8-bit',
    'WebM VP8 plays direct in the client.',
  ),
  entry(
    'mpeg4',
    'MPEG-4 Part 2 (DivX / Xvid)',
    ['mpeg4', 'msmpeg4v1', 'msmpeg4v2', 'msmpeg4v3'],
    ['Simple', 'Advanced Simple'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'DivX/Xvid and MS-MPEG4 variants transcode server-side; no user action.',
  ),
  entry(
    'mpeg2',
    'MPEG-2',
    ['mpeg2video'],
    ['Simple', 'Main', 'High'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'DVD/broadcast MPEG-2 transcodes server-side; interlaced sources deinterlace (§16).',
  ),
  entry(
    'mpeg1',
    'MPEG-1',
    ['mpeg1video'],
    ['Constrained Parameters'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'MPEG-1 program streams transcode server-side.',
  ),
  entry(
    'h263',
    'H.263',
    ['h263', 'h263p', 'flv1'],
    ['Baseline', 'H.263+'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'H.263 and its FLV Sorenson Spark variant transcode server-side.',
  ),
  entry(
    'vc1',
    'VC-1 / WMV3',
    ['vc1', 'wmv3'],
    ['Simple', 'Main', 'Advanced'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'VC-1/WMV3 (incl. Blu-ray and WMV HD) transcodes server-side.',
  ),
  entry(
    'wmv-legacy',
    'WMV1 / WMV2',
    ['wmv1', 'wmv2'],
    ['WMV1', 'WMV2'],
    [8],
    'playable',
    'never',
    'H.264 High 8-bit',
    'Legacy Windows Media Video transcodes server-side.',
  ),
  entry(
    'realvideo',
    'RealVideo',
    ['rv10', 'rv20', 'rv30', 'rv40'],
    ['RV10', 'RV20', 'RV30', 'RV40'],
    [8],
    'partial',
    'never',
    'H.264 High 8-bit',
    'Status: server ffmpeg decodes RV10–RV40 where built in; failures state the codec, never a blank panel.',
  ),
  entry(
    'theora',
    'Theora',
    ['theora'],
    ['Theora I'],
    [8],
    'playable',
    'sometimes',
    'H.264 High 8-bit',
    'Ogg Theora direct where the client still decodes it, otherwise server transcode.',
  ),
  entry(
    'dirac',
    'Dirac / VC-2',
    ['dirac', 'vc2'],
    ['Dirac', 'VC-2'],
    [8, 10],
    'partial',
    'never',
    'H.264 High 8-bit',
    'Status: Dirac/VC-2 decodes server-side where ffmpeg carries it; otherwise the status is stated.',
  ),
  entry(
    'prores',
    'ProRes',
    ['prores'],
    ['Proxy', 'LT', '422', '422 HQ', '4444', '4444 XQ', 'RAW (status)'],
    [10, 12],
    'partial',
    'never',
    'H.264 High 8-bit (4444 alpha: VP9-alpha WebM)',
    'All ProRes flavours transcode server-side; 4444 alpha follows the alpha route, ProRes RAW is status-only.',
  ),
  entry(
    'dnx',
    'DNxHD / DNxHR',
    ['dnxhd'],
    ['DNxHD', 'DNxHR LB/SQ/HQ/HQX/444'],
    [8, 10, 12],
    'playable',
    'never',
    'H.264 High 8-bit',
    'Avid DNxHD/DNxHR mezzanine transcodes server-side.',
  ),
  entry(
    'cineform',
    'CineForm',
    ['cfhd'],
    ['CineForm'],
    [10, 12],
    'partial',
    'never',
    'H.264 High 8-bit',
    'Status: CineForm decodes server-side where ffmpeg carries it; otherwise the status is stated.',
  ),
  entry(
    'ffv1',
    'FFV1 (archival)',
    ['ffv1'],
    ['Version 1', 'Version 3'],
    [8, 10, 12, 16],
    'playable',
    'never',
    'H.264 High 8-bit',
    'Lossless FFV1 archival masters transcode for playback; the master file is untouched.',
  ),
  entry(
    'mjpeg',
    'MJPEG',
    ['mjpeg', 'mjpegb'],
    ['MJPEG', 'MJPEG-B'],
    [8],
    'playable',
    'sometimes',
    'H.264 High 8-bit',
    'Motion JPEG direct where the client decodes it, otherwise server transcode.',
  ),
  entry(
    'jpeg2000',
    'JPEG 2000',
    ['jpeg2000'],
    ['JPEG 2000'],
    [8, 10, 12],
    'playable',
    'never',
    'H.264 High 8-bit',
    'JPEG 2000 (incl. DCP essence) transcodes server-side.',
  ),
  entry(
    'lossless',
    'HuffYUV / Ut Video / Lagarith',
    ['huffyuv', 'ffvhuff', 'utvideo', 'lagarith', 'magicyuv', 'v210'],
    ['HuffYUV', 'Ut Video', 'Lagarith (status)', 'MagicYUV', 'v210'],
    [8, 10, 16],
    'partial',
    'never',
    'H.264 High 8-bit',
    'Lossless capture codecs transcode server-side; Lagarith decodes where ffmpeg carries it, else status.',
  ),
  entry(
    'flash-screen',
    'Flash Screen Video / Sorenson Spark',
    ['flashsv', 'flashsv2', 'flv1'],
    ['Screen Video', 'Screen Video 2', 'Sorenson Spark'],
    [8],
    'partial',
    'never',
    'H.264 High 8-bit',
    'Status: legacy Flash screen/Spark codecs transcode server-side where ffmpeg decodes them.',
  ),
];

export interface CodecsCatalogue {
  total: number;
  playable: number;
  partial: number;
  statusOnly: number;
  clientCommon: number;
  codecs: VideoCodecEntry[];
}

export interface CodecClassification {
  codec: VideoCodecEntry | null;
  matchedBy: 'probe' | 'none';
  bitDepth: number | null;
  chroma: string | null;
  hasAlpha: boolean;
  /** True for 10-bit H.264 (Hi10P), which no browser decodes. */
  hi10p: boolean;
  note: string;
}

export type HdrKind = 'sdr' | 'hdr10' | 'hdr10plus' | 'hlg' | 'dolby-vision';

export interface HdrPlan {
  kind: HdrKind;
  mode: 'sdr' | 'passthrough' | 'tonemap-sdr' | 'hlg-convert' | 'dv-base-layer' | 'status';
  warnings: string[];
  note: string;
}

export type StereoMode = 'mono' | 'side-by-side' | 'top-bottom' | 'frame-packed' | 'anaglyph';

export interface DisplayGeometry {
  displayWidth: number;
  displayHeight: number;
  /** Display aspect ratio as a reduced-ish decimal, 3 places. */
  dar: number;
  anamorphic: boolean;
  rotation: 0 | 90 | 180 | 270;
  rotated: boolean;
  stereoMode: StereoMode;
  perEyeWidth: number | null;
  perEyeHeight: number | null;
  warnings: string[];
  note: string;
}

export type CodecAction = 'direct' | 'transcode' | 'status' | 'probe';

export interface VideoCodecPlan {
  action: CodecAction;
  label: string;
  status: CodecStatus | 'unknown';
  transcodeTarget: string | null;
  reasons: string[];
  warnings: string[];
  hdr: HdrPlan;
  geometry: DisplayGeometry;
}

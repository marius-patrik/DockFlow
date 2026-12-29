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

export function codecsCatalogue(): CodecsCatalogue {
  return {
    total: VIDEO_CODECS.length,
    playable: VIDEO_CODECS.filter((c) => c.status === 'playable').length,
    partial: VIDEO_CODECS.filter((c) => c.status === 'partial').length,
    statusOnly: VIDEO_CODECS.filter((c) => c.status === 'status-only').length,
    clientCommon: VIDEO_CODECS.filter((c) => c.clientDirect === 'common').length,
    codecs: VIDEO_CODECS,
  };
}

/** Bit depth from an ffprobe pixel-format name; null when unknown. */
export function pixFmtBitDepth(pixFmt: string | null | undefined): number | null {
  if (!pixFmt) return null;
  const fmt = pixFmt.toLowerCase();
  if (/(p16|16le|16be|gray16|rgba64|bgra64|gbrp16)/.test(fmt)) return 16;
  if (/(p14|14le|14be)/.test(fmt)) return 14;
  if (/(p12|12le|12be|gbrp12)/.test(fmt)) return 12;
  if (/(p10|10le|10be|gbrp10|x2rgb10)/.test(fmt)) return 10;
  if (/(p9|9le|9be)/.test(fmt)) return 9;
  if (/^(gray|yuv|yuva|rgb|bgr|gbrp|nv|p010|p210|p410)/.test(fmt)) {
    return fmt.startsWith('p0') || fmt.startsWith('p2') || fmt.startsWith('p4') ? 10 : 8;
  }
  return null;
}

/** Chroma subsampling label from a pixel-format name. */
export function pixFmtChroma(pixFmt: string | null | undefined): string | null {
  if (!pixFmt) return null;
  const fmt = pixFmt.toLowerCase();
  if (/444|gbrp|rgb|bgr/.test(fmt)) return '4:4:4';
  if (/422|p210|yuyv|uyvy/.test(fmt)) return '4:2:2';
  if (/420|nv12|nv21|p010/.test(fmt)) return '4:2:0';
  if (/411|410/.test(fmt)) return '4:1:1';
  if (/^gray/.test(fmt)) return 'mono';
  return null;
}

/** Whether a pixel format carries an alpha channel. */
export function pixFmtHasAlpha(pixFmt: string | null | undefined): boolean {
  if (!pixFmt) return false;
  return /^(yuva|gbrap|rgba|bgra|argb|abgr|ya)/.test(pixFmt.toLowerCase());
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

export function classifyVideoCodec(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  pixFmt?: string | null | undefined;
}): CodecClassification {
  const name = (input.codecName ?? '').trim().toLowerCase();
  const codec = VIDEO_CODECS.find((c) => c.probeNames.includes(name)) ?? null;
  const bitDepth = pixFmtBitDepth(input.pixFmt);
  const hi10p =
    codec?.id === 'h264' && (bitDepth === 10 || /high 10|hi10p/i.test(input.profile ?? ''));
  return {
    codec,
    matchedBy: codec ? 'probe' : 'none',
    bitDepth,
    chroma: pixFmtChroma(input.pixFmt),
    hasAlpha: pixFmtHasAlpha(input.pixFmt),
    hi10p,
    note: codec
      ? codec.note
      : name
        ? `Unknown video codec "${name}": the server probes and attempts a transcode; failure states the codec, never a blank panel.`
        : 'No codec name yet: ffprobe identifies the stream before any playback decision.',
  };
}

export type HdrKind = 'sdr' | 'hdr10' | 'hdr10plus' | 'hlg' | 'dolby-vision';

export interface HdrPlan {
  kind: HdrKind;
  mode: 'sdr' | 'passthrough' | 'tonemap-sdr' | 'hlg-convert' | 'dv-base-layer' | 'status';
  warnings: string[];
  note: string;
}

/**
 * HDR handling decision (§3): PQ/HLG transfer + BT.2020 primaries,
 * static (HDR10) vs dynamic (HDR10+/Dolby Vision) metadata, and what
 * happens when the client display is SDR-only.
 */
export function hdrPlan(input: {
  colorTransfer?: string | null | undefined;
  colorPrimaries?: string | null | undefined;
  hasStaticMetadata?: boolean | undefined;
  hdr10Plus?: boolean | undefined;
  dolbyVisionProfile?: number | null | undefined;
  clientHdr?: boolean | undefined;
}): HdrPlan {
  const transfer = (input.colorTransfer ?? '').toLowerCase();
  const primaries = (input.colorPrimaries ?? '').toLowerCase();
  const warnings: string[] = [];
  if (input.dolbyVisionProfile != null) {
    const profile = input.dolbyVisionProfile;
    if (profile === 5) {
      return {
        kind: 'dolby-vision',
        mode: 'status',
        warnings: [
          'Dolby Vision profile 5 has no HDR10 base layer; colours would be wrong without DV decode.',
        ],
        note: 'Status: Dolby Vision profile 5 needs a licensed DV decoder (§30); use an HDR10/HLG rendition instead.',
      };
    }
    return {
      kind: 'dolby-vision',
      mode: 'dv-base-layer',
      warnings: [
        'Dolby Vision enhancement layer is not preserved; the HDR10/HLG base layer plays.',
      ],
      note: `Dolby Vision profile ${profile}: base layer plays (${input.clientHdr ? 'HDR passthrough' : 'tone-mapped to SDR'}), DV metadata stated, not silently dropped.`,
    };
  }
  if (transfer === 'arib-std-b67' || transfer === 'hlg') {
    return {
      kind: 'hlg',
      mode: input.clientHdr ? 'passthrough' : 'hlg-convert',
      warnings,
      note: input.clientHdr
        ? 'HLG passes through to the HDR display.'
        : 'HLG converts cleanly to SDR for this display (HLG is display-referred).',
    };
  }
  if (transfer === 'smpte2084' || transfer === 'pq') {
    if (primaries && primaries !== 'bt2020') {
      warnings.push(
        `PQ transfer with ${primaries} primaries is unusual; primaries are honoured as tagged.`,
      );
    }
    if (input.hdr10Plus) {
      warnings.push(
        'HDR10+ dynamic metadata is not preserved through transcode; static HDR10 metadata is.',
      );
    }
    if (!input.hasStaticMetadata) {
      warnings.push(
        'No static mastering metadata (MaxCLL/FALL absent); tone mapping uses defaults.',
      );
    }
    return {
      kind: input.hdr10Plus ? 'hdr10plus' : 'hdr10',
      mode: input.clientHdr ? 'passthrough' : 'tonemap-sdr',
      warnings,
      note: input.clientHdr
        ? 'HDR10 PQ/BT.2020 passes through to the HDR display.'
        : 'HDR10 tone-maps to SDR server-side for this display.',
    };
  }
  return {
    kind: 'sdr',
    mode: 'sdr',
    warnings,
    note:
      primaries === 'bt2020'
        ? 'SDR transfer with BT.2020 primaries: wide gamut is honoured end-to-end, not clipped to BT.709.'
        : 'SDR (BT.601/709 primaries honoured as tagged).',
  };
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

/**
 * Display geometry (§3): anamorphic SAR/DAR, rotation metadata (with
 * manual override winning), and 3D packing per-eye dimensions.
 */
export function displayGeometryPlan(input: {
  width?: number | null | undefined;
  height?: number | null | undefined;
  sarNum?: number | null | undefined;
  sarDen?: number | null | undefined;
  rotationMetadata?: number | null | undefined;
  rotationOverride?: number | null | undefined;
  stereoMode?: StereoMode | null | undefined;
}): DisplayGeometry {
  const width = Math.max(0, Math.round(input.width ?? 0));
  const height = Math.max(0, Math.round(input.height ?? 0));
  const sarNum = input.sarNum && input.sarNum > 0 ? input.sarNum : 1;
  const sarDen = input.sarDen && input.sarDen > 0 ? input.sarDen : 1;
  const anamorphic = sarNum !== sarDen;
  const rawRotation = input.rotationOverride ?? input.rotationMetadata ?? 0;
  const normalized = (((Math.round(rawRotation / 90) * 90) % 360) + 360) % 360;
  const rotation = normalized as 0 | 90 | 180 | 270;
  const rotated = rotation === 90 || rotation === 270;
  const warnings: string[] = [];
  if (rawRotation % 90 !== 0) {
    warnings.push(`Rotation ${rawRotation}° is not a quarter turn; snapped to ${rotation}°.`);
  }
  let displayWidth = Math.round((width * sarNum) / sarDen);
  let displayHeight = height;
  if (rotated) [displayWidth, displayHeight] = [displayHeight, displayWidth];
  const stereoMode = input.stereoMode ?? 'mono';
  let perEyeWidth: number | null = null;
  let perEyeHeight: number | null = null;
  if (stereoMode === 'side-by-side') {
    perEyeWidth = Math.floor(displayWidth / 2);
    perEyeHeight = displayHeight;
  } else if (stereoMode === 'top-bottom') {
    perEyeWidth = displayWidth;
    perEyeHeight = Math.floor(displayHeight / 2);
  } else if (stereoMode === 'frame-packed') {
    perEyeWidth = displayWidth;
    perEyeHeight = displayHeight;
    warnings.push(
      'Frame-packed MVC: per-eye decode depends on server MVC support; SBS/TAB renditions are the fallback.',
    );
  } else if (stereoMode === 'anaglyph') {
    perEyeWidth = displayWidth;
    perEyeHeight = displayHeight;
  }
  return {
    displayWidth,
    displayHeight,
    dar: displayHeight > 0 ? Math.round((displayWidth / displayHeight) * 1000) / 1000 : 0,
    anamorphic,
    rotation,
    rotated,
    stereoMode,
    perEyeWidth,
    perEyeHeight,
    warnings,
    note: [
      anamorphic
        ? `Anamorphic SAR ${sarNum}:${sarDen} stretches ${width}×${height} to ${displayWidth}×${displayHeight}.`
        : 'Square pixels.',
      rotation
        ? `Rotation ${rotation}° ${input.rotationOverride != null ? 'from manual override' : 'from container metadata'} honoured.`
        : input.rotationOverride != null
          ? 'Manual override clears the metadata rotation.'
          : 'No rotation.',
      stereoMode !== 'mono' ? `3D ${stereoMode}: ${perEyeWidth}×${perEyeHeight} per eye.` : '2D.',
    ].join(' '),
  };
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

/**
 * One playback decision for a probed video stream (§3): direct only
 * when the client probes decode of this codec/profile/bit-depth;
 * otherwise a transparent server transcode — no user action, never a
 * refusal. Status-only cases state why and what to do instead.
 */
export function videoCodecPlan(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  pixFmt?: string | null | undefined;
  width?: number | null | undefined;
  height?: number | null | undefined;
  fps?: number | null | undefined;
  clientDirect?: boolean | undefined;
  colorTransfer?: string | null | undefined;
  colorPrimaries?: string | null | undefined;
  hasStaticMetadata?: boolean | undefined;
  hdr10Plus?: boolean | undefined;
  dolbyVisionProfile?: number | null | undefined;
  clientHdr?: boolean | undefined;
  fieldOrder?: string | null | undefined;
  sarNum?: number | null | undefined;
  sarDen?: number | null | undefined;
  rotationMetadata?: number | null | undefined;
  rotationOverride?: number | null | undefined;
  stereoMode?: StereoMode | null | undefined;
}): VideoCodecPlan {
  const classification = classifyVideoCodec(input);
  const hdr = hdrPlan(input);
  const geometry = displayGeometryPlan(input);
  const reasons: string[] = [];
  const warnings: string[] = [...hdr.warnings, ...geometry.warnings];
  const width = input.width ?? 0;
  const height = input.height ?? 0;
  const fps = input.fps ?? 0;
  if (width >= 7680 || height >= 4320) {
    warnings.push(
      '8K source: the rendition ladder caps at the client display; the 8K master is not streamed whole.',
    );
  } else if (width >= 3840 || height >= 2160) {
    reasons.push('4K source: ladder offers 2160p down to 360p, capped by display and bandwidth.');
  }
  if (fps > 60) {
    warnings.push(
      `High frame rate (${Math.round(fps)} fps): direct where the display supports it, ladder renditions may cap at 60 fps.`,
    );
  }
  const interlaced = ['tt', 'bb', 'tb', 'bt'].includes((input.fieldOrder ?? '').toLowerCase());
  if (interlaced) {
    reasons.push(
      'Interlaced source: server deinterlaces (bwdif/yadif, §16) during transcode; direct playback states combing risk.',
    );
  }
  if (classification.hasAlpha) {
    reasons.push(
      'Alpha channel present: VP9-alpha WebM keeps transparency over the panel background; H.264 renditions composite onto the background.',
    );
    warnings.push(
      'Alpha-preserving transcode transport is partial: direct VP9-alpha plays with transparency today.',
    );
  }
  if (hdr.mode === 'status') {
    return {
      action: 'status',
      label: classification.codec?.label ?? input.codecName ?? 'Unknown codec',
      status: 'partial',
      transcodeTarget: null,
      reasons: [hdr.note],
      warnings,
      hdr,
      geometry,
    };
  }
  if (!classification.codec) {
    return {
      action: input.codecName ? 'transcode' : 'probe',
      label: input.codecName ?? 'Unknown codec',
      status: 'unknown',
      transcodeTarget: input.codecName ? 'H.264 High 8-bit' : null,
      reasons: [classification.note],
      warnings,
      hdr,
      geometry,
    };
  }
  const codec = classification.codec;
  if (classification.hi10p) {
    reasons.push(
      'Hi10P (10-bit H.264) is not browser-decodable: transparent server transcode to 8-bit, no user action.',
    );
  }
  if ((classification.bitDepth ?? 8) > 8 && !classification.hi10p) {
    reasons.push(
      `${classification.bitDepth}-bit ${codec.label}: direct only where the client probes ${classification.bitDepth}-bit decode, otherwise server transcode.`,
    );
  }
  if (
    classification.chroma &&
    classification.chroma !== '4:2:0' &&
    classification.chroma !== 'mono'
  ) {
    reasons.push(
      `${classification.chroma} chroma: client decode is rare; server transcode converts to 4:2:0.`,
    );
  }
  const direct =
    Boolean(input.clientDirect) &&
    codec.clientDirect !== 'never' &&
    !classification.hi10p &&
    !interlaced &&
    hdr.mode !== 'tonemap-sdr';
  if (direct) {
    reasons.push(`Client probes ${codec.label} decode: plays direct, server only serves ranges.`);
    return {
      action: 'direct',
      label: codec.label,
      status: codec.status,
      transcodeTarget: null,
      reasons,
      warnings,
      hdr,
      geometry,
    };
  }
  reasons.push(
    codec.clientDirect === 'never'
      ? `${codec.label} is not browser-decodable: transparent server transcode to ${codec.transcodeTarget}, no user action.`
      : `${codec.label} not probed as client-decodable here: server transcode to ${codec.transcodeTarget}.`,
  );
  if (codec.status === 'partial') warnings.push(codec.note);
  return {
    action: 'transcode',
    label: codec.label,
    status: codec.status,
    transcodeTarget: codec.transcodeTarget,
    reasons,
    warnings,
    hdr,
    geometry,
  };
}

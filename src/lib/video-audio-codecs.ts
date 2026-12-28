/**
 * Audio codecs & tracks engine (VLC parity §4, slice 39): the single
 * catalogue of every audio codec family the player decodes (direct in
 * the client where it can, otherwise by transparent server transcode
 * to AAC), plus pure classification/planning decisions over ffprobe
 * stream facts: channel layout + downmix, sample-rate/bit-depth
 * handling, track labels + default/language selection rules, external
 * (dub/commentary) audio delay, ReplayGain application and bitstream
 * passthrough status. No DOM, no filesystem: unit-tested, shared by
 * server procedures and the Audio codecs sidebar section. The §10
 * effects chain (src/lib/video-audio.ts) still owns EQ/loudness/etc.;
 * this engine explains and predicts the decode/track decisions.
 */

export type AudioCodecStatus = 'playable' | 'partial' | 'status-only';
/** How often a browser client decodes this codec without the server. */
export type AudioClientDirect = 'common' | 'sometimes' | 'never';

export interface AudioCodecEntry {
  id: string;
  label: string;
  /** ffprobe `codec_name` tokens that identify this family. */
  probeNames: string[];
  profiles: string[];
  lossless: boolean;
  /** Object-based audio (Atmos / DTS:X) rides on this family. */
  objectBased: boolean;
  status: AudioCodecStatus;
  clientDirect: AudioClientDirect;
  /** What the server transcodes to when the client cannot decode. */
  transcodeTarget: string;
  note: string;
}

const entry = (
  id: string,
  label: string,
  probeNames: string[],
  profiles: string[],
  lossless: boolean,
  objectBased: boolean,
  status: AudioCodecStatus,
  clientDirect: AudioClientDirect,
  note: string,
): AudioCodecEntry => ({
  id,
  label,
  probeNames,
  profiles,
  lossless,
  objectBased,
  status,
  clientDirect,
  transcodeTarget: 'AAC-LC stereo (or Opus where the client probes it)',
  note,
});

export const AUDIO_CODECS: AudioCodecEntry[] = [
  entry(
    'aac',
    'AAC',
    ['aac'],
    ['LC', 'HE-AAC v1 (SBR)', 'HE-AAC v2 (SBR+PS)', 'Main', 'SSR', 'LTP', 'xHE-AAC/USAC (status)'],
    false,
    false,
    'partial',
    'common',
    'AAC-LC and HE-AAC v1/v2 play direct in the client; xHE-AAC/USAC is status-stated and transcodes server-side where ffmpeg decodes it.',
  ),
  entry(
    'mp3',
    'MP3',
    ['mp3', 'mp3float'],
    ['MPEG-1 Layer III', 'MPEG-2/2.5 LSF'],
    false,
    false,
    'playable',
    'common',
    'MP3 plays direct in the client at every sample rate.',
  ),
  entry(
    'mp2',
    'MP2',
    ['mp2', 'mp2float'],
    ['MPEG-1 Layer II', 'MPEG-2 Layer II'],
    false,
    false,
    'playable',
    'sometimes',
    'Broadcast/DVD MP2 direct where the client probes it, otherwise transparent server transcode.',
  ),
  entry(
    'opus',
    'Opus',
    ['opus'],
    ['Opus (CELT/SILK hybrid)'],
    false,
    false,
    'playable',
    'common',
    'Opus plays direct in the client, mono through 7.1 (family-1 mapping).',
  ),
  entry(
    'vorbis',
    'Vorbis',
    ['vorbis'],
    ['Vorbis I'],
    false,
    false,
    'playable',
    'sometimes',
    'Ogg/WebM Vorbis direct where the client still decodes it, otherwise server transcode.',
  ),
  entry(
    'flac',
    'FLAC',
    ['flac'],
    ['FLAC (16/24-bit)'],
    true,
    false,
    'playable',
    'sometimes',
    'Lossless FLAC direct where the client probes it; otherwise server transcode keeps the master untouched.',
  ),
  entry(
    'alac',
    'ALAC',
    ['alac'],
    ['Apple Lossless (16/20/24/32-bit)'],
    true,
    false,
    'playable',
    'sometimes',
    'ALAC direct in Safari-family clients, otherwise transparent server transcode.',
  ),
  entry(
    'ac3',
    'AC-3 (Dolby Digital)',
    ['ac3'],
    ['AC-3 1.0–5.1'],
    false,
    false,
    'playable',
    'sometimes',
    'AC-3 direct only where the client probes Dolby decode (§30); otherwise server transcode with downmix.',
  ),
  entry(
    'eac3',
    'E-AC-3 (Dolby Digital Plus)',
    ['eac3'],
    ['E-AC-3', 'E-AC-3 + Atmos JOC (object status)'],
    false,
    true,
    'partial',
    'sometimes',
    'E-AC-3 core transcodes server-side (or direct where probed); Atmos JOC objects are status-stated, the channel core plays.',
  ),
  entry(
    'dts',
    'DTS / DTS-HD MA / DTS:X',
    ['dts'],
    ['DTS core', 'DTS-ES', 'DTS-HD HRA', 'DTS-HD MA (lossless)', 'DTS:X (object status)'],
    true,
    true,
    'partial',
    'never',
    'Status: no browser decodes DTS; the server decodes core/HD-MA where ffmpeg carries it and transcodes, DTS:X objects are stated, the bed plays (§30).',
  ),
  entry(
    'truehd',
    'TrueHD / Atmos',
    ['truehd', 'mlp'],
    ['Dolby TrueHD (lossless)', 'MLP', 'TrueHD + Atmos (object status)'],
    true,
    true,
    'partial',
    'never',
    'Status: TrueHD/MLP decodes server-side to the channel bed; Atmos objects need a licensed renderer (§30), stated not silently dropped.',
  ),
  entry(
    'pcm',
    'PCM',
    [
      'pcm_s16le',
      'pcm_s16be',
      'pcm_s24le',
      'pcm_s24be',
      'pcm_s32le',
      'pcm_s32be',
      'pcm_f32le',
      'pcm_f64le',
      'pcm_u8',
      'pcm_s8',
      'pcm_alaw',
      'pcm_mulaw',
      'pcm_bluray',
      'pcm_dvd',
    ],
    ['8/16/24/32-bit integer', '32/64-bit float', 'A-law / µ-law', 'Blu-ray/DVD PCM'],
    true,
    false,
    'playable',
    'sometimes',
    'PCM at every depth/rate transcodes server-side (or direct in WAV where probed); A-law/µ-law telephony PCM included.',
  ),
  entry(
    'adpcm',
    'ADPCM',
    [
      'adpcm_ima_wav',
      'adpcm_ima_qt',
      'adpcm_ms',
      'adpcm_yamaha',
      'adpcm_swf',
      'adpcm_g726',
      'adpcm_g722',
    ],
    ['IMA WAV/QT', 'Microsoft', 'Yamaha', 'SWF', 'G.726', 'G.722'],
    false,
    false,
    'playable',
    'never',
    'ADPCM variants (games, legacy WAV/QuickTime, telephony) transcode server-side; no user action.',
  ),
  entry(
    'wma',
    'WMA / WMA Pro',
    ['wmav1', 'wmav2', 'wmapro', 'wmalossless', 'wmavoice'],
    ['WMA1', 'WMA2', 'WMA Pro', 'WMA Lossless', 'WMA Voice'],
    false,
    false,
    'partial',
    'never',
    'WMA/WMA Pro transcode server-side; WMA Lossless/Voice decode where ffmpeg carries them, else the status is stated.',
  ),
  entry(
    'realaudio',
    'RealAudio',
    ['ralf', 'cook', 'sipr', 'atrac3', 'ra_144', 'ra_288'],
    ['RealAudio Lossless', 'Cook', 'Sipro', 'ATRAC3-in-RA', 'RA 14.4/28.8'],
    false,
    false,
    'partial',
    'never',
    'Status: server ffmpeg decodes Cook/Sipro/ATRAC3 RealAudio where built in; failures state the codec, never a blank panel.',
  ),
  entry(
    'amr',
    'AMR-NB / AMR-WB',
    ['amrnb', 'amrwb'],
    ['AMR-NB 8 kHz', 'AMR-WB 16 kHz'],
    false,
    false,
    'playable',
    'sometimes',
    'AMR narrow/wideband direct where the client probes it, otherwise server transcode (upsampled cleanly).',
  ),
  entry(
    'gsm',
    'GSM',
    ['gsm', 'gsm_ms'],
    ['GSM 06.10', 'GSM Microsoft'],
    false,
    false,
    'playable',
    'never',
    'GSM telephony audio transcodes server-side.',
  ),
  entry(
    'speex',
    'Speex',
    ['speex'],
    ['Speex narrow/wide/ultra-wideband'],
    false,
    false,
    'playable',
    'never',
    'Speex voice audio transcodes server-side.',
  ),
];

export interface AudioCodecsCatalogue {
  total: number;
  playable: number;
  partial: number;
  statusOnly: number;
  clientCommon: number;
  lossless: number;
  codecs: AudioCodecEntry[];
}

export function audioCodecsCatalogue(): AudioCodecsCatalogue {
  return {
    total: AUDIO_CODECS.length,
    playable: AUDIO_CODECS.filter((c) => c.status === 'playable').length,
    partial: AUDIO_CODECS.filter((c) => c.status === 'partial').length,
    statusOnly: AUDIO_CODECS.filter((c) => c.status === 'status-only').length,
    clientCommon: AUDIO_CODECS.filter((c) => c.clientDirect === 'common').length,
    lossless: AUDIO_CODECS.filter((c) => c.lossless).length,
    codecs: AUDIO_CODECS,
  };
}

/** Bit depth / float facts from an ffprobe sample-format name. */
export function sampleFmtFacts(sampleFmt: string | null | undefined): {
  bitDepth: number | null;
  float: boolean;
  planar: boolean;
} {
  if (!sampleFmt) return { bitDepth: null, float: false, planar: false };
  const fmt = sampleFmt.toLowerCase();
  const planar = fmt.endsWith('p');
  if (fmt.startsWith('dbl')) return { bitDepth: 64, float: true, planar };
  if (fmt.startsWith('flt')) return { bitDepth: 32, float: true, planar };
  if (fmt.startsWith('s64')) return { bitDepth: 64, float: false, planar };
  if (fmt.startsWith('s32')) return { bitDepth: 32, float: false, planar };
  if (fmt.startsWith('s24')) return { bitDepth: 24, float: false, planar };
  if (fmt.startsWith('s16')) return { bitDepth: 16, float: false, planar };
  if (fmt.startsWith('u8') || fmt.startsWith('s8')) return { bitDepth: 8, float: false, planar };
  return { bitDepth: null, float: false, planar };
}

export interface AudioCodecClassification {
  codec: AudioCodecEntry | null;
  matchedBy: 'probe' | 'none';
  bitDepth: number | null;
  float: boolean;
  /** HE-AAC SBR/PS profile detected from the ffprobe profile string. */
  heAac: 'v1' | 'v2' | null;
  note: string;
}

export function classifyAudioCodec(input: {
  codecName?: string | null;
  profile?: string | null;
  sampleFmt?: string | null;
}): AudioCodecClassification {
  const name = (input.codecName ?? '').trim().toLowerCase();
  const codec = AUDIO_CODECS.find((c) => c.probeNames.includes(name)) ?? null;
  const facts = sampleFmtFacts(input.sampleFmt);
  const profile = (input.profile ?? '').toLowerCase();
  const heAac =
    codec?.id === 'aac' && /he-aac v2|sbr\+ps|parametric/.test(profile)
      ? 'v2'
      : codec?.id === 'aac' && /he-aac|sbr/.test(profile)
        ? 'v1'
        : null;
  return {
    codec,
    matchedBy: codec ? 'probe' : 'none',
    bitDepth: facts.bitDepth,
    float: facts.float,
    heAac,
    note: codec
      ? codec.note
      : name
        ? `Unknown audio codec "${name}": the server probes and attempts a transcode; failure states the codec, never a blank panel.`
        : 'No codec name yet: ffprobe identifies the stream before any playback decision.',
  };
}

export interface ChannelLayoutPlan {
  channels: number;
  /** Human label: mono, stereo, 5.1, 7.1, … */
  label: string;
  layout: string;
  outputChannels: number;
  downmix: boolean;
  /** ITU-R BS.775-style stereo downmix coefficients, when downmixing. */
  coefficients: string | null;
  note: string;
}

const LAYOUT_BY_CHANNELS: Record<number, { label: string; layout: string }> = {
  1: { label: 'mono', layout: 'mono' },
  2: { label: 'stereo', layout: 'stereo' },
  3: { label: '2.1', layout: '2.1' },
  4: { label: '4.0', layout: '4.0' },
  5: { label: '5.0', layout: '5.0' },
  6: { label: '5.1', layout: '5.1' },
  7: { label: '6.1', layout: '6.1' },
  8: { label: '7.1', layout: '7.1' },
};

/**
 * Channel layout + downmix decision (§4): mono→7.1 sources, stereo /
 * headphone output. Downmix coefficients follow ITU-R BS.775
 * (centre/surrounds at −3 dB, LFE dropped unless the §10 matrix says
 * otherwise); the server applies them with ffmpeg pan/aresample.
 */
export function channelLayoutPlan(input: {
  channels?: number | null;
  channelLayout?: string | null;
  outputChannels?: number | null;
}): ChannelLayoutPlan {
  const channels = Math.min(32, Math.max(0, Math.round(input.channels ?? 0)));
  const outputChannels = Math.min(8, Math.max(1, Math.round(input.outputChannels ?? 2)));
  const known = LAYOUT_BY_CHANNELS[channels];
  const label = known?.label ?? (channels > 0 ? `${channels} channels` : 'unknown');
  const layout = (input.channelLayout ?? '').trim() || known?.layout || 'unknown';
  const downmix = channels > outputChannels;
  const coefficients = !downmix
    ? null
    : outputChannels === 1
      ? 'mono = 0.5·(L+R) + 0.707·C + 0.5·(Ls+Rs); LFE dropped'
      : channels >= 6
        ? 'Lo = L + 0.707·C + 0.707·Ls; Ro = R + 0.707·C + 0.707·Rs; LFE dropped'
        : 'Lo = L + 0.707·C; Ro = R + 0.707·C (surrounds fold at 0.707 where present)';
  return {
    channels,
    label,
    layout,
    outputChannels,
    downmix,
    coefficients,
    note:
      channels === 0
        ? 'Channel count unknown until ffprobe reads the stream.'
        : downmix
          ? `${label} (${layout}) downmixes to ${outputChannels === 1 ? 'mono' : 'stereo'} server-side; dialogue stays centred, no clipping (normalised).`
          : channels < outputChannels
            ? `${label} source plays as-is on ${outputChannels}-channel output (no fake upmix; §10 spatial widening is opt-in).`
            : `${label} (${layout}) matches the output; no downmix.`,
  };
}

export interface AudioTrackFacts {
  index: number;
  codec?: string | null;
  language?: string | null;
  title?: string | null;
  channels?: number | null;
  isDefault?: boolean;
  isForced?: boolean;
}

/** Track label from container metadata: language — title · codec · layout. */
export function formatAudioTrackLabel(track: AudioTrackFacts): string {
  const language = (track.language ?? '').trim() || 'und';
  const title = (track.title ?? '').trim();
  const codec =
    classifyAudioCodec({ codecName: track.codec }).codec?.label ?? track.codec ?? 'unknown codec';
  const layout = track.channels ? channelLayoutPlan({ channels: track.channels }).label : null;
  const parts = [title, codec, layout].filter(Boolean);
  return `${language} — ${parts.join(' · ')}`;
}

export interface AudioTrackSelection {
  /** Chosen stream index, or null for disabled / no tracks. */
  index: number | null;
  disabled: boolean;
  reason: string;
  labels: string[];
}

/**
 * Default/forced track selection rules (§4): an explicit disable wins,
 * then the viewer's language-preference order (first match, default
 * flag breaks ties inside one language), then the container default
 * flag, then the first track. Forced-flagged audio (rare; usually a
 * subtitle concept) never overrides a language preference.
 */
export function selectAudioTrack(
  tracks: AudioTrackFacts[],
  preferences: { languages?: string[]; disabled?: boolean } = {},
): AudioTrackSelection {
  const labels = tracks.map(formatAudioTrackLabel);
  if (preferences.disabled) {
    return {
      index: null,
      disabled: true,
      reason: 'Audio disabled: video-only playback (no audio stream mapped).',
      labels,
    };
  }
  if (tracks.length === 0) {
    return { index: null, disabled: false, reason: 'No audio tracks in this source.', labels };
  }
  const languages = (preferences.languages ?? [])
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);
  for (const language of languages) {
    const matches = tracks.filter((t) => (t.language ?? '').toLowerCase() === language);
    if (matches.length > 0) {
      const chosen = matches.find((t) => t.isDefault) ?? matches[0]!;
      return {
        index: chosen.index,
        disabled: false,
        reason: `Language preference "${language}" matched ${formatAudioTrackLabel(chosen)}.`,
        labels,
      };
    }
  }
  const fallback = tracks.find((t) => t.isDefault) ?? tracks[0]!;
  return {
    index: fallback.index,
    disabled: false,
    reason: fallback.isDefault
      ? `No language preference matched; container default ${formatAudioTrackLabel(fallback)} plays.`
      : `No language preference or default flag; first track ${formatAudioTrackLabel(fallback)} plays.`,
    labels,
  };
}

export interface ExternalAudioPlan {
  delayMs: number;
  clamped: boolean;
  /** ffmpeg audio filter for the delay, null at zero. */
  filter: string | null;
  note: string;
}

/**
 * External audio (dub/commentary) delay plan (§4): delay clamps to
 * ±60 s (the §9 A/V-sync bound); positive delays the external track
 * with adelay, negative trims its head with atrim+asetpts.
 */
export function externalAudioPlan(input: { delayMs?: number | null }): ExternalAudioPlan {
  const requested = Math.round(input.delayMs ?? 0);
  const delayMs = Math.min(60_000, Math.max(-60_000, requested));
  const filter =
    delayMs > 0
      ? `adelay=${delayMs}:all=1`
      : delayMs < 0
        ? `atrim=start=${(-delayMs / 1000).toFixed(3)},asetpts=PTS-STARTPTS`
        : null;
  return {
    delayMs,
    clamped: delayMs !== requested,
    filter,
    note:
      delayMs === 0
        ? 'External audio plays in sync as muxed.'
        : delayMs > 0
          ? `External audio delayed ${delayMs} ms to line up with the picture.`
          : `External audio advanced ${-delayMs} ms (head trimmed) to line up with the picture.`,
  };
}

export interface ReplayGainPlan {
  mode: 'off' | 'track' | 'album';
  appliedDb: number;
  peakCapped: boolean;
  note: string;
}

/**
 * ReplayGain application decision (§4, applied by the §10 chain):
 * track vs album gain, capped so gain+peak never exceeds 0 dBFS when
 * clipping prevention is on (EBU R128 loudness lives in §10/§12).
 */
export function replayGainPlan(input: {
  mode?: 'off' | 'track' | 'album';
  trackGainDb?: number | null;
  albumGainDb?: number | null;
  trackPeak?: number | null;
  albumPeak?: number | null;
  preventClipping?: boolean;
}): ReplayGainPlan {
  const mode = input.mode ?? 'off';
  if (mode === 'off') {
    return {
      mode,
      appliedDb: 0,
      peakCapped: false,
      note: 'ReplayGain off: programme loudness as mastered (§10 loudness normalisation is separate).',
    };
  }
  const gain = mode === 'album' ? input.albumGainDb : input.trackGainDb;
  const peak = mode === 'album' ? input.albumPeak : input.trackPeak;
  if (gain == null) {
    return {
      mode,
      appliedDb: 0,
      peakCapped: false,
      note: `No ${mode} ReplayGain tag on this source; scan loudness (§12) to write one.`,
    };
  }
  let appliedDb = Math.round(gain * 100) / 100;
  let peakCapped = false;
  if (input.preventClipping !== false && peak != null && peak > 0) {
    const maxDb = Math.round(-20 * Math.log10(peak) * 100) / 100;
    if (appliedDb > maxDb) {
      appliedDb = maxDb;
      peakCapped = true;
    }
  }
  return {
    mode,
    appliedDb,
    peakCapped,
    note: `${mode === 'album' ? 'Album' : 'Track'} ReplayGain ${appliedDb > 0 ? '+' : ''}${appliedDb} dB applied${peakCapped ? ', capped at the peak so nothing clips' : ''}.`,
  };
}

export type AudioCodecAction = 'direct' | 'transcode' | 'status' | 'probe' | 'disabled';

export interface AudioCodecPlan {
  action: AudioCodecAction;
  label: string;
  status: AudioCodecStatus | 'unknown';
  transcodeTarget: string | null;
  reasons: string[];
  warnings: string[];
  layout: ChannelLayoutPlan;
  passthrough: string;
}

/**
 * One playback decision for a probed audio stream (§4): direct only
 * when the client probes decode of this codec; otherwise a transparent
 * server transcode — no user action, never a refusal. Bitstream
 * passthrough is status-stated (browser/Tauri limits, §30): the server
 * decodes and the client receives PCM/AAC, so AV receivers see decoded
 * audio, not the original bitstream.
 */
export function audioCodecPlan(input: {
  codecName?: string | null;
  profile?: string | null;
  sampleFmt?: string | null;
  channels?: number | null;
  channelLayout?: string | null;
  sampleRate?: number | null;
  clientDirect?: boolean;
  outputChannels?: number | null;
  disabled?: boolean;
}): AudioCodecPlan {
  const classification = classifyAudioCodec(input);
  const layout = channelLayoutPlan(input);
  const reasons: string[] = [];
  const warnings: string[] = [];
  const passthrough =
    'Bitstream passthrough status: browsers and the Tauri webview expose no HDMI/ARC bitstream path (§30), so AC-3/E-AC-3/DTS/TrueHD are decoded server-side and delivered as AAC/PCM; an AV receiver receives decoded audio, not the original bitstream.';
  if (input.disabled) {
    return {
      action: 'disabled',
      label: classification.codec?.label ?? input.codecName ?? 'Audio',
      status: classification.codec?.status ?? 'unknown',
      transcodeTarget: null,
      reasons: ['Audio track disabled: video-only playback, no audio stream is mapped or served.'],
      warnings,
      layout,
      passthrough,
    };
  }
  const sampleRate = input.sampleRate ?? 0;
  if (sampleRate > 0 && sampleRate < 16_000) {
    reasons.push(
      `${sampleRate} Hz telephony-rate source: upsampled cleanly server-side, no pitch change.`,
    );
  } else if (sampleRate > 48_000) {
    reasons.push(
      `${Math.round(sampleRate / 1000)} kHz hi-res source: direct where probed, ladder renditions resample to 48 kHz (§10 resampler quality).`,
    );
  }
  if (classification.bitDepth != null && classification.bitDepth >= 24) {
    reasons.push(
      `${classification.bitDepth}-bit${classification.float ? ' float' : ''} samples: preserved through server decode, dithered only at the final AAC/PCM step.`,
    );
  }
  if (classification.heAac) {
    reasons.push(
      `HE-AAC ${classification.heAac} (SBR${classification.heAac === 'v2' ? '+parametric stereo' : ''}): decoded at full rate, not the half-rate core.`,
    );
  }
  if (layout.downmix) reasons.push(layout.note);
  if (!classification.codec) {
    return {
      action: input.codecName ? 'transcode' : 'probe',
      label: input.codecName ?? 'Unknown codec',
      status: 'unknown',
      transcodeTarget: input.codecName ? 'AAC-LC stereo' : null,
      reasons: [classification.note, ...reasons],
      warnings,
      layout,
      passthrough,
    };
  }
  const codec = classification.codec;
  if (codec.objectBased) {
    warnings.push(
      `${codec.label}: object audio (Atmos/DTS:X) is status-stated — the channel bed plays decoded; objects need a licensed renderer (§30).`,
    );
  }
  if (codec.lossless) {
    reasons.push(
      `${codec.label} is lossless: the master file is untouched; only the served rendition is encoded.`,
    );
  }
  const direct = Boolean(input.clientDirect) && codec.clientDirect !== 'never' && !layout.downmix;
  if (direct) {
    reasons.push(`Client probes ${codec.label} decode: plays direct, server only serves ranges.`);
    return {
      action: 'direct',
      label: codec.label,
      status: codec.status,
      transcodeTarget: null,
      reasons,
      warnings,
      layout,
      passthrough,
    };
  }
  reasons.push(
    codec.clientDirect === 'never'
      ? `${codec.label} is not browser-decodable: transparent server transcode to ${codec.transcodeTarget}, no user action.`
      : layout.downmix
        ? `${codec.label} decodes server-side so the ${layout.label}→stereo downmix is exact, then serves AAC.`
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
    layout,
    passthrough,
  };
}
  entry('aac', 'AAC', ['aac'], ['LC', 'HE-AAC v1 (SBR)', 'HE-AAC v2 (SBR+PS)', 'Main', 'SSR', 'LTP', 'xHE-AAC/USAC (status)'], false, false, 'partial', 'common',
    'AAC-LC and HE-AAC v1/v2 play direct in the client; xHE-AAC/USAC is status-stated and transcodes server-side where ffmpeg decodes it.'),
  entry('mp3', 'MP3', ['mp3', 'mp3float'], ['MPEG-1 Layer III', 'MPEG-2/2.5 LSF'], false, false, 'playable', 'common',
    'MP3 plays direct in the client at every sample rate.'),
  entry('mp2', 'MP2', ['mp2', 'mp2float'], ['MPEG-1 Layer II', 'MPEG-2 Layer II'], false, false, 'playable', 'sometimes',
    'Broadcast/DVD MP2 direct where the client probes it, otherwise transparent server transcode.'),
  entry('opus', 'Opus', ['opus'], ['Opus (CELT/SILK hybrid)'], false, false, 'playable', 'common',
    'Opus plays direct in the client, mono through 7.1 (family-1 mapping).'),
  entry('vorbis', 'Vorbis', ['vorbis'], ['Vorbis I'], false, false, 'playable', 'sometimes',
    'Ogg/WebM Vorbis direct where the client still decodes it, otherwise server transcode.'),
  entry('flac', 'FLAC', ['flac'], ['FLAC (16/24-bit)'], true, false, 'playable', 'sometimes',
    'Lossless FLAC direct where the client probes it; otherwise server transcode keeps the master untouched.'),
  entry('alac', 'ALAC', ['alac'], ['Apple Lossless (16/20/24/32-bit)'], true, false, 'playable', 'sometimes',
    'ALAC direct in Safari-family clients, otherwise transparent server transcode.'),
  entry('ac3', 'AC-3 (Dolby Digital)', ['ac3'], ['AC-3 1.0–5.1'], false, false, 'playable', 'sometimes',
    'AC-3 direct only where the client probes Dolby decode (§30); otherwise server transcode with downmix.'),
  entry('eac3', 'E-AC-3 (Dolby Digital Plus)', ['eac3'], ['E-AC-3', 'E-AC-3 + Atmos JOC (object status)'], false, true, 'partial', 'sometimes',
    'E-AC-3 core transcodes server-side (or direct where probed); Atmos JOC objects are status-stated, the channel core plays.'),
  entry('dts', 'DTS / DTS-HD MA / DTS:X', ['dts'], ['DTS core', 'DTS-ES', 'DTS-HD HRA', 'DTS-HD MA (lossless)', 'DTS:X (object status)'], true, true, 'partial', 'never',
    'Status: no browser decodes DTS; the server decodes core/HD-MA where ffmpeg carries it and transcodes, DTS:X objects are stated, the bed plays (§30).'),
  entry('truehd', 'TrueHD / Atmos', ['truehd', 'mlp'], ['Dolby TrueHD (lossless)', 'MLP', 'TrueHD + Atmos (object status)'], true, true, 'partial', 'never',
    'Status: TrueHD/MLP decodes server-side to the channel bed; Atmos objects need a licensed renderer (§30), stated not silently dropped.'),
  entry('pcm', 'PCM', ['pcm_s16le', 'pcm_s16be', 'pcm_s24le', 'pcm_s24be', 'pcm_s32le', 'pcm_s32be', 'pcm_f32le', 'pcm_f64le', 'pcm_u8', 'pcm_s8', 'pcm_alaw', 'pcm_mulaw', 'pcm_bluray', 'pcm_dvd'], ['8/16/24/32-bit integer', '32/64-bit float', 'A-law / µ-law', 'Blu-ray/DVD PCM'], true, false, 'playable', 'sometimes',
    'PCM at every depth/rate transcodes server-side (or direct in WAV where probed); A-law/µ-law telephony PCM included.'),
  entry('adpcm', 'ADPCM', ['adpcm_ima_wav', 'adpcm_ima_qt', 'adpcm_ms', 'adpcm_yamaha', 'adpcm_swf', 'adpcm_g726', 'adpcm_g722'], ['IMA WAV/QT', 'Microsoft', 'Yamaha', 'SWF', 'G.726', 'G.722'], false, false, 'playable', 'never',
    'ADPCM variants (games, legacy WAV/QuickTime, telephony) transcode server-side; no user action.'),
  entry('wma', 'WMA / WMA Pro', ['wmav1', 'wmav2', 'wmapro', 'wmalossless', 'wmavoice'], ['WMA1', 'WMA2', 'WMA Pro', 'WMA Lossless', 'WMA Voice'], false, false, 'partial', 'never',
    'WMA/WMA Pro transcode server-side; WMA Lossless/Voice decode where ffmpeg carries them, else the status is stated.'),
  entry('realaudio', 'RealAudio', ['ralf', 'cook', 'sipr', 'atrac3', 'ra_144', 'ra_288'], ['RealAudio Lossless', 'Cook', 'Sipro', 'ATRAC3-in-RA', 'RA 14.4/28.8'], false, false, 'partial', 'never',
    'Status: server ffmpeg decodes Cook/Sipro/ATRAC3 RealAudio where built in; failures state the codec, never a blank panel.'),
  entry('amr', 'AMR-NB / AMR-WB', ['amrnb', 'amrwb'], ['AMR-NB 8 kHz', 'AMR-WB 16 kHz'], false, false, 'playable', 'sometimes',
    'AMR narrow/wideband direct where the client probes it, otherwise server transcode (upsampled cleanly).'),
  entry('gsm', 'GSM', ['gsm', 'gsm_ms'], ['GSM 06.10', 'GSM Microsoft'], false, false, 'playable', 'never',
    'GSM telephony audio transcodes server-side.'),
  entry('speex', 'Speex', ['speex'], ['Speex narrow/wide/ultra-wideband'], false, false, 'playable', 'never',
    'Speex voice audio transcodes server-side.'),
  const codec = classifyAudioCodec({ codecName: track.codec }).codec?.label ?? track.codec ?? 'unknown codec';
    return { index: null, disabled: true, reason: 'Audio disabled: video-only playback (no audio stream mapped).', labels };
  const languages = (preferences.languages ?? []).map((l) => l.trim().toLowerCase()).filter(Boolean);
    return { mode, appliedDb: 0, peakCapped: false, note: 'ReplayGain off: programme loudness as mastered (§10 loudness normalisation is separate).' };
    return { mode, appliedDb: 0, peakCapped: false, note: `No ${mode} ReplayGain tag on this source; scan loudness (§12) to write one.` };
    reasons.push(`${sampleRate} Hz telephony-rate source: upsampled cleanly server-side, no pitch change.`);
    reasons.push(`${codec.label} is lossless: the master file is untouched; only the served rendition is encoded.`);
    return { action: 'direct', label: codec.label, status: codec.status, transcodeTarget: null, reasons, warnings, layout, passthrough };

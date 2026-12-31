import type { HdrPlan } from './video-codecs';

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

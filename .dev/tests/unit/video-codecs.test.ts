import { describe, expect, test } from 'bun:test';
import { classifyVideoCodec } from '../../../packages/client/src/lib/classify-video-codec';
import { codecsCatalogue } from '../../../packages/client/src/lib/codecs-catalogue';
import { displayGeometryPlan } from '../../../packages/client/src/lib/display-geometry-plan';
import { hdrPlan } from '../../../packages/client/src/lib/hdr-plan';
import { pixFmtBitDepth } from '../../../packages/client/src/lib/pix-fmt-bit-depth';
import { pixFmtChroma } from '../../../packages/client/src/lib/pix-fmt-chroma';
import { pixFmtHasAlpha } from '../../../packages/client/src/lib/pix-fmt-has-alpha';
import { videoCodecPlan } from '../../../packages/client/src/lib/video-codec-plan';
import { VIDEO_CODECS } from '../../../packages/client/src/lib/video-codecs';

describe('video codecs (slice 38, §3)', () => {
  test('catalogue covers every §3 codec family', () => {
    const { total, playable, partial, statusOnly, clientCommon } = codecsCatalogue();
    expect(total).toBe(22);
    expect(playable + partial + statusOnly).toBe(total);
    expect(clientCommon).toBeGreaterThan(0);
    const probeNames = new Set(VIDEO_CODECS.flatMap((c) => c.probeNames));
    for (const name of [
      'h264',
      'hevc',
      'av1',
      'vp9',
      'vp8',
      'mpeg4',
      'mpeg2video',
      'mpeg1video',
      'h263',
      'vc1',
      'wmv3',
      'wmv1',
      'wmv2',
      'rv40',
      'theora',
      'dirac',
      'prores',
      'dnxhd',
      'cfhd',
      'ffv1',
      'mjpeg',
      'jpeg2000',
      'huffyuv',
      'utvideo',
      'lagarith',
      'flashsv',
      'flv1',
    ]) {
      expect(probeNames.has(name)).toBe(true);
    }
    for (const codec of VIDEO_CODECS) {
      expect(codec.profiles.length).toBeGreaterThan(0);
      expect(codec.bitDepths.length).toBeGreaterThan(0);
      expect(codec.transcodeTarget.length).toBeGreaterThan(0);
      expect(codec.note.length).toBeGreaterThan(0);
    }
  });

  test('pixel format facts: bit depth, chroma, alpha', () => {
    expect(pixFmtBitDepth('yuv420p')).toBe(8);
    expect(pixFmtBitDepth('yuv420p10le')).toBe(10);
    expect(pixFmtBitDepth('yuv422p12le')).toBe(12);
    expect(pixFmtBitDepth('gbrp16le')).toBe(16);
    expect(pixFmtBitDepth('p010le')).toBe(10);
    expect(pixFmtBitDepth('unknownfmt')).toBeNull();
    expect(pixFmtChroma('yuv420p10le')).toBe('4:2:0');
    expect(pixFmtChroma('yuv422p10le')).toBe('4:2:2');
    expect(pixFmtChroma('yuva444p10le')).toBe('4:4:4');
    expect(pixFmtHasAlpha('yuva420p')).toBe(true);
    expect(pixFmtHasAlpha('gbrap12le')).toBe(true);
    expect(pixFmtHasAlpha('yuv420p')).toBe(false);
  });

  test('classify: Hi10P, alpha, unknown never refused', () => {
    const hi10p = classifyVideoCodec({
      codecName: 'h264',
      profile: 'High 10',
      pixFmt: 'yuv420p10le',
    });
    expect(hi10p.codec?.id).toBe('h264');
    expect(hi10p.hi10p).toBe(true);
    expect(classifyVideoCodec({ codecName: 'h264', pixFmt: 'yuv420p' }).hi10p).toBe(false);
    expect(classifyVideoCodec({ codecName: 'vp9', pixFmt: 'yuva420p' }).hasAlpha).toBe(true);
    const unknown = classifyVideoCodec({ codecName: 'somefuturecodec' });
    expect(unknown.codec).toBeNull();
    expect(unknown.note).toContain('attempts a transcode');
    expect(classifyVideoCodec({}).matchedBy).toBe('none');
  });

  test('plan: direct only when probed, otherwise transparent transcode', () => {
    expect(
      videoCodecPlan({ codecName: 'h264', pixFmt: 'yuv420p', clientDirect: true }).action,
    ).toBe('direct');
    expect(
      videoCodecPlan({ codecName: 'h264', pixFmt: 'yuv420p10le', clientDirect: true }).action,
    ).toBe('transcode');
    const prores = videoCodecPlan({
      codecName: 'prores',
      pixFmt: 'yuv422p10le',
      clientDirect: true,
    });
    expect(prores.action).toBe('transcode');
    expect(prores.reasons.join(' ')).toContain('no user action');
    expect(
      videoCodecPlan({ codecName: 'mpeg2video', fieldOrder: 'tt' }).reasons.join(' '),
    ).toContain('deinterlaces');
    expect(videoCodecPlan({}).action).toBe('probe');
    expect(videoCodecPlan({ codecName: 'mystery' }).action).toBe('transcode');
  });

  test('plan: 4K/8K/HFR and alpha warnings are stated', () => {
    const uhd = videoCodecPlan({ codecName: 'hevc', width: 3840, height: 2160, fps: 120 });
    expect(uhd.reasons.join(' ')).toContain('4K');
    expect(uhd.warnings.join(' ')).toContain('High frame rate');
    expect(
      videoCodecPlan({ codecName: 'av1', width: 7680, height: 4320 }).warnings.join(' '),
    ).toContain('8K');
    const alpha = videoCodecPlan({ codecName: 'vp9', pixFmt: 'yuva420p', clientDirect: true });
    expect(alpha.warnings.join(' ')).toContain('Alpha-preserving');
  });

  test('HDR plan: HDR10/HDR10+/HLG/Dolby Vision/SDR', () => {
    expect(
      hdrPlan({ colorTransfer: 'smpte2084', colorPrimaries: 'bt2020', clientHdr: true }).mode,
    ).toBe('passthrough');
    const tonemap = hdrPlan({ colorTransfer: 'smpte2084', hdr10Plus: true });
    expect(tonemap.kind).toBe('hdr10plus');
    expect(tonemap.mode).toBe('tonemap-sdr');
    expect(tonemap.warnings.join(' ')).toContain('HDR10+');
    expect(hdrPlan({ colorTransfer: 'arib-std-b67' }).mode).toBe('hlg-convert');
    expect(hdrPlan({ colorTransfer: 'arib-std-b67', clientHdr: true }).mode).toBe('passthrough');
    expect(hdrPlan({ dolbyVisionProfile: 8, clientHdr: true }).mode).toBe('dv-base-layer');
    expect(hdrPlan({ dolbyVisionProfile: 5 }).mode).toBe('status');
    expect(hdrPlan({ colorPrimaries: 'bt2020' }).note).toContain('wide gamut');
    expect(videoCodecPlan({ codecName: 'hevc', dolbyVisionProfile: 5 }).action).toBe('status');
  });

  test('geometry: anamorphic SAR, rotation override, 3D packing', () => {
    const ana = displayGeometryPlan({ width: 720, height: 576, sarNum: 64, sarDen: 45 });
    expect(ana.anamorphic).toBe(true);
    expect(ana.displayWidth).toBe(1024);
    expect(ana.dar).toBeCloseTo(1.778, 2);
    const phone = displayGeometryPlan({ width: 1920, height: 1080, rotationMetadata: 90 });
    expect(phone.displayWidth).toBe(1080);
    expect(phone.displayHeight).toBe(1920);
    const override = displayGeometryPlan({
      width: 1920,
      height: 1080,
      rotationMetadata: 90,
      rotationOverride: 0,
    });
    expect(override.rotation).toBe(0);
    expect(override.note).toContain('Manual override');
    const sbs = displayGeometryPlan({ width: 3840, height: 1080, stereoMode: 'side-by-side' });
    expect(sbs.perEyeWidth).toBe(1920);
    const tab = displayGeometryPlan({ width: 1920, height: 2160, stereoMode: 'top-bottom' });
    expect(tab.perEyeHeight).toBe(1080);
    expect(
      displayGeometryPlan({ width: 1920, height: 1080, stereoMode: 'frame-packed' }).warnings.join(
        ' ',
      ),
    ).toContain('MVC');
  });
});

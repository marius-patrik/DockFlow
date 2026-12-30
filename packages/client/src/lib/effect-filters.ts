import { thresholdFilter } from './threshold-filter';
import { validateFilterChain } from './validate-filter-chain';
import type { EffectsState } from './video-display';
import { escapeDrawtext } from './video-display-escape-drawtext';

/**
 * Single-input effect filters in application order. Graph effects
 * (mirror/kaleidoscope/puzzle/gradient/scopes/logo) are returned by
 * displayGraphStages because they need split/overlay stages.
 */
export function effectFilters(effects: EffectsState): string[] {
  const f: string[] = [];
  if (effects.detelecine) f.push('detelecine');
  if (effects.frameRate > 0) {
    f.push(
      effects.motionInterpolate
        ? `minterpolate=fps=${effects.frameRate}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`
        : `fps=${effects.frameRate}`,
    );
  }
  if (effects.toneMap !== 'off') {
    // Tag as PQ/BT.2020 first so zscale has a path; for genuine HDR
    // sources the tags already match, for SDR this is the documented
    // inverse-status approximation (curve still applies).
    f.push(
      'setparams=range=limited:color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc',
      'zscale=t=linear:npl=100',
      'format=gbrpf32le',
      'zscale=p=bt709',
      `tonemap=tonemap=${effects.toneMap}:desat=0`,
      'zscale=t=bt709:m=bt709:r=tv',
      'format=yuv420p',
    );
  }
  if (effects.colourSpace !== 'off') {
    f.push(
      'setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
      `colorspace=all=${effects.colourSpace}:range=tv`,
    );
  }
  if (effects.chromaKeyEnabled) {
    const colour = `0x${effects.chromaKeyColour.slice(1)}`;
    f.push(
      `chromakey=color=${colour}:similarity=${effects.chromaKeyTolerance}:blend=${effects.chromaKeyBlend}`,
      'format=yuv420p',
    );
  }
  if (effects.water) {
    const shift = 'X+8*sin(Y/12+T*2)';
    f.push(`geq=r='r(${shift},Y)':g='g(${shift},Y)':b='b(${shift},Y)'`);
  }
  if (effects.motionBlur >= 2) f.push(`tmix=frames=${effects.motionBlur}`);
  if (effects.blur > 0) f.push(`gblur=sigma=${effects.blur}`);
  if (effects.sharpen > 0) f.push(`unsharp=5:5:${effects.sharpen}:5:5:0`);
  if (effects.sepia > 0) {
    const s = effects.sepia;
    const mix = (sepia: number[], identity: number[]) =>
      sepia
        .map((value, i) => ((identity[i] ?? 0) + (value - (identity[i] ?? 0)) * s).toFixed(3))
        .join(':');
    f.push(
      `colorchannelmixer=${mix([0.393, 0.769, 0.189], [1, 0, 0])}:0:${mix([0.349, 0.686, 0.168], [0, 1, 0])}:0:${mix([0.272, 0.534, 0.131], [0, 0, 1])}`,
    );
  }
  if (effects.posterize >= 2) f.push(`elbg=l=${effects.posterize}`);
  const threshold = thresholdFilter(effects.threshold);
  if (threshold) f.push(threshold);
  if (effects.edgeDetect) f.push('edgedetect=mode=colormix');
  if (effects.emboss) {
    const kernel = '-2 -1 0 -1 1 1 0 1 2';
    f.push(`convolution=${kernel}:${kernel}:${kernel}:${kernel}`);
  }
  if (effects.psychedelic) f.push("hue=h='t*60':s=1.5");
  if (effects.invert) f.push('negate');
  if (effects.grain > 0) f.push(`noise=alls=${Math.round(effects.grain)}:allf=t`);
  const custom = validateFilterChain(effects.customChain ?? '');
  if (custom.ok) f.push(custom.chain);
  const overlay = effects.overlay;
  if (overlay.marqueeText) {
    const x = overlay.marqueeScroll ? 'w-mod(t*120\\,w+tw)' : '(w-tw)/2';
    f.push(
      `drawtext=text='${escapeDrawtext(overlay.marqueeText)}':fontsize=${overlay.marqueeFontSize}:fontcolor=white:borderw=2:x='${x}':y=h-th-24`,
    );
  }
  if (overlay.timecode) {
    f.push(
      "drawtext=text='%{pts\\:hms}':fontsize=28:fontcolor=white:box=1:boxcolor=black@0.5:x=16:y=16",
    );
  }
  return f;
}

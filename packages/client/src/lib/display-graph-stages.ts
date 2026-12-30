import type { EffectsState, GraphStage } from './video-display';

/** Multi-input stages (split/overlay) applied after effectFilters. */
export function displayGraphStages(
  effects: EffectsState,
  logoAbsPath: string | null,
): GraphStage[] {
  const stages: GraphStage[] = [];
  if (effects.mirror) {
    stages.push({
      graph: '[in]crop=iw/2:ih:0:0,split[mirA][mirB];[mirB]hflip[mirC];[mirA][mirC]hstack[out]',
    });
  }
  if (effects.kaleidoscope) {
    stages.push({
      graph:
        '[in]crop=iw/2:ih/2:0:0,split=4[kA][kB][kC][kD];[kB]hflip[kE];[kC]vflip[kF];[kD]hflip,vflip[kG];[kA][kE]hstack[kTop];[kF][kG]hstack[kBot];[kTop][kBot]vstack[out]',
    });
  }
  if (effects.puzzle) {
    // 3x3 tile shuffle (deterministic permutation, VLC puzzle homage).
    const tiles = [4, 0, 8, 2, 6, 1, 7, 3, 5];
    const splits = tiles.map((_, i) => `[pz${i}]`).join('');
    const crops = tiles
      .map((tile, i) => {
        const col = tile % 3;
        const row = Math.floor(tile / 3);
        return `[pz${i}]crop=iw/3:ih/3:iw*${col}/3:ih*${row}/3[pzt${i}]`;
      })
      .join(';');
    stages.push({
      graph: `[in]split=9${splits};${crops};[pzt0][pzt1][pzt2]hstack=inputs=3[pzr0];[pzt3][pzt4][pzt5]hstack=inputs=3[pzr1];[pzt6][pzt7][pzt8]hstack=inputs=3[pzr2];[pzr0][pzr1][pzr2]vstack=inputs=3[out]`,
    });
  }
  if (effects.gradient) {
    stages.push({
      graph:
        '[in]split[grBase][grRef];gradients=s=64x64:c0=0xff5a00:c1=0x0044ff:speed=0.01[grGrad];[grGrad][grRef]scale2ref[grScaled][grRefOut];[grRefOut]nullsink;[grBase][grScaled]blend=all_mode=overlay:all_opacity=0.35[out]',
    });
  }
  const scope = effects.overlay.scope;
  if (scope !== 'off') {
    const scopeFilter =
      scope === 'histogram'
        ? 'histogram=display_mode=stack,scale=320:120'
        : scope === 'waveform'
          ? 'waveform=display=overlay:scale=ire,scale=320:120'
          : 'vectorscope=m=color2,scale=160:160';
    stages.push({
      graph: `[in]split[scBase][scSrc];[scSrc]${scopeFilter}[scScope];[scBase][scScope]overlay=12:12[out]`,
    });
  }
  if (logoAbsPath) {
    const esc = logoAbsPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
    const position = {
      'top-left': '16:16',
      'top-right': 'main_w-overlay_w-16:16',
      'bottom-left': '16:main_h-overlay_h-16',
      'bottom-right': 'main_w-overlay_w-16:main_h-overlay_h-16',
      center: '(main_w-overlay_w)/2:(main_h-overlay_h)/2',
    }[effects.overlay.logoPosition];
    stages.push({
      graph: `movie='${esc}',format=rgba,colorchannelmixer=aa=${effects.overlay.logoOpacity}[logo];[in][logo]overlay=${position}:shortest=0[out]`,
    });
  }
  return stages;
}

import type { SlideTransition } from '../../lib/slide-model';

export function transitionXml(t: SlideTransition): string {
  if (t.kind === 'none' && t.advanceAfterMs <= 0) return '';
  const advClick = t.advanceOnClick ? 1 : 0;
  const advTm = t.advanceAfterMs > 0 ? ` advTm="${t.advanceAfterMs}"` : '';
  const inner =
    t.kind === 'fade'
      ? '<p:fade/>'
      : t.kind === 'push'
        ? '<p:push dir="l"/>'
        : t.kind === 'wipe'
          ? '<p:wipe dir="l"/>'
          : t.kind === 'zoom'
            ? '<p:zoom/>'
            : t.kind === 'dissolve'
              ? '<p:dissolve/>'
              : t.kind === 'split'
                ? '<p:split orient="horz" dir="out"/>'
                : '<p:fade/>';
  return `<p:transition spd="med" advClick="${advClick}"${advTm} dur="${t.durationMs}">${inner}</p:transition>`;
}

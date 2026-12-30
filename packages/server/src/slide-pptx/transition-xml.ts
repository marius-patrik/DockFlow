import { normalizeTransition } from '@dockflow/client/lib/normalize-transition';
import { transitionInfo } from '@dockflow/client/lib/transition-info';
import type { SlideTransition } from '@dockflow/plugin-slide/functions/slide-model';

const DIR8: Record<SlideTransition['direction'], string> = {
  left: 'l',
  right: 'r',
  top: 'u',
  bottom: 'd',
  topLeft: 'lu',
  topRight: 'ru',
  bottomLeft: 'ld',
  bottomRight: 'rd',
};

/** DrawingML transition XML for every §6 kind (slice 16).
 * Morph uses the p14 extension inside mc:AlternateContent with a
 * fade fallback, matching PowerPoint's own output shape. */
export function transitionXml(raw: SlideTransition): string {
  const t = normalizeTransition(raw);
  if (t.kind === 'none' && t.advanceAfterMs <= 0 && t.sound === 'none') return '';
  const advClick = t.advanceOnClick ? 1 : 0;
  const advTm = t.advanceAfterMs > 0 ? ` advTm="${t.advanceAfterMs}"` : '';
  const snd =
    t.sound !== 'none'
      ? `<p:sndAc><p:stSnd${t.soundLoop ? ' loop="1"' : ''}><p:snd name="${t.sound}"/></p:stSnd></p:sndAc>`
      : '';
  const dir = DIR8[t.direction];
  const orient = t.orientation === 'horizontal' ? 'horz' : 'vert';
  let inner: string;
  switch (t.kind) {
    case 'none':
      inner = '<p:fade/>';
      break;
    case 'fade':
    case 'appear':
    case 'dynamicContent':
      inner = `<p:fade${t.throughBlack ? ' thruBlk="1"' : ''}/>`;
      break;
    case 'cut':
    case 'flashOnce':
      inner = `<p:cut${t.throughBlack || t.kind === 'flashOnce' ? ' thruBlk="1"' : ''}/>`;
      break;
    case 'push':
      inner = `<p:push dir="${dir}"/>`;
      break;
    case 'wipe':
    case 'glitter':
      inner = `<p:${t.kind} dir="${dir}"/>`;
      break;
    case 'split':
      inner = `<p:split orient="${orient}" dir="${t.inOut}"/>`;
      break;
    case 'reveal':
      inner = `<p:reveal dir="${dir}"/>`;
      break;
    case 'randomBars':
      inner = `<p:randomBar dir="${orient}"/>`;
      break;
    case 'shape':
      inner = `<p:${t.shape} dir="${t.inOut}"/>`;
      break;
    case 'uncover':
      inner = `<p:pull dir="${dir}"/>`;
      break;
    case 'cover':
      inner = `<p:cover dir="${dir}"/>`;
      break;
    case 'checkerboard':
      inner = `<p:checker dir="${dir}" pattern="${t.pattern}"/>`;
      break;
    case 'blinds':
      inner = `<p:blinds dir="${orient}"/>`;
      break;
    case 'clock':
      inner = `<p:wheel spokes="${t.spokes}"/>`;
      break;
    case 'box':
      inner = `<p:box dir="${t.inOut}"/>`;
      break;
    case 'zoom':
      inner = `<p:zoom dir="${t.inOut}"/>`;
      break;
    case 'doors':
    case 'window':
      inner = `<p:${transitionInfo(t.kind).pptx} dir="${orient}"/>`;
      break;
    case 'shred':
      inner = `<p:shred pattern="${t.pattern}"/>`;
      break;
    case 'morph':
      return (
        `<mc:AlternateContent><mc:Choice xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p14">` +
        `<p:transition spd="med" advClick="${advClick}"${advTm} dur="${t.durationMs}"><p14:morph option="byObject"/>${snd}</p:transition></mc:Choice>` +
        `<mc:Fallback><p:transition spd="med" advClick="${advClick}"${advTm} dur="${t.durationMs}"><p:fade/>${snd}</p:transition></mc:Fallback></mc:AlternateContent>`
      );
    default:
      inner = `<p:${transitionInfo(t.kind).pptx} dir="${dir}"/>`;
  }
  return `<p:transition spd="med" advClick="${advClick}"${advTm} dur="${t.durationMs}">${inner}${snd}</p:transition>`;
}

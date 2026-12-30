import type { DeinterlaceMode } from './video-display';

/**
 * VLC deinterlace mode -> ffmpeg filter. blend/linear/mean/x/phosphor
 * are the closest ffmpeg equivalents (kerndeint threshold variants,
 * field averaging via tmix, lagfun phosphor decay); bob doubles the
 * frame rate like VLC. Documented as equivalents, not bit-identical.
 */
export function deinterlaceFilter(mode: DeinterlaceMode): string | null {
  switch (mode) {
    case 'off':
      return null;
    case 'blend':
      return 'yadif=mode=send_frame:parity=auto:deint=all,tmix=frames=2';
    case 'bob':
      return 'yadif=mode=send_field:parity=auto:deint=all';
    case 'discard':
      return 'field=top';
    case 'linear':
      return 'kerndeint=thresh=0:map=0:order=0:sharp=0:twoway=0';
    case 'mean':
      return 'kerndeint=thresh=10:map=0:order=0:sharp=1:twoway=1';
    case 'x':
      return 'kerndeint=thresh=10:map=1:order=0:sharp=1:twoway=1';
    case 'yadif':
      return 'yadif=mode=send_frame:parity=auto:deint=all';
    case 'bwdif':
      return 'bwdif=mode=send_frame:parity=auto:deint=all';
    case 'w3fdif':
      return 'w3fdif=mode=send_frame:parity=auto:deint=all';
    case 'phosphor':
      return 'yadif=mode=send_field:parity=auto:deint=all,lagfun=decay=0.92';
  }
}

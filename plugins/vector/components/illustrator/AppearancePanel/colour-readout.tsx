import { contrastRatio } from '@/lib/illustrator/colour-contrast-ratio';
import { hexToCmyk } from '@/lib/illustrator/hex-to-cmyk';
import { hexToHsb } from '@/lib/illustrator/hex-to-hsb';
import { hexToLab } from '@/lib/illustrator/hex-to-lab';

export function ColourReadout({ color }: { color: string }) {
  const hsb = hexToHsb(color);
  const cmyk = hexToCmyk(color);
  const lab = hexToLab(color);
  const round = (v: number) => Math.round(v);
  return (
    <p className="text-caption leading-caption text-muted-foreground">
      HSB {round(hsb.h)}° {round(hsb.s)}% {round(hsb.b)}% · CMYK {round(cmyk.c)} {round(cmyk.m)}{' '}
      {round(cmyk.y)} {round(cmyk.k)} · Lab {round(lab.l)} {round(lab.a)} {round(lab.b)} · contrast
      on white {contrastRatio(color, '#ffffff').toFixed(2)}:1
    </p>
  );
}

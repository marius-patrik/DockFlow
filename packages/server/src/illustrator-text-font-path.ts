import { TRPCError } from '@trpc/server';
import { listFonts } from './list-fonts';

export function fontPath(family: string, bold = false, italic = false): string {
  const families = listFonts();
  const found =
    families.find((f) => f.family.toLowerCase() === family.toLowerCase()) ?? families[0];
  if (!found)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'No server font available for shaping',
    });
  const want = bold && italic ? 'Bold Italic' : bold ? 'Bold' : italic ? 'Italic' : 'Regular';
  const style = found.styles.find((s) => s.style === want) ?? found.styles[0];
  if (!style)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'No server font available for shaping',
    });
  return style.path;
}

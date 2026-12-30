import type { Cx } from './sheet-functions-shared';

export const fmtCx = (c: Cx): string => {
  const re = Math.round(c.re * 1e12) / 1e12;
  const im = Math.round(c.im * 1e12) / 1e12;
  if (im === 0) return String(re);
  if (re === 0) return `${im}i`;
  return `${re}${im < 0 ? '-' : '+'}${Math.abs(im)}i`;
};

import { diffPageImages } from './diff-page-images';
import type { PageImage, PageSetDiff } from './verification';

/** Visual diff over whole documents: page counts must align, then per-page. */
export function diffPageSets(
  a: PageImage[],
  b: PageImage[],
  options: { channelTolerance?: number; maxDifferingRatio?: number } = {},
): PageSetDiff {
  const pages = a.slice(0, Math.min(a.length, b.length)).map((page, index) => {
    const other = b[index] as PageImage;
    return diffPageImages(page, other, options);
  });
  const samePageCount = a.length === b.length;
  return {
    pageCountA: a.length,
    pageCountB: b.length,
    samePageCount,
    pages,
    pass: samePageCount && pages.every((page) => page.pass),
  };
}

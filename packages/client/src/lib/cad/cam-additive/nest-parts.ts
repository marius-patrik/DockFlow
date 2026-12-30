import type { NestingPart, NestingResult } from './additive-result-types';
import { clamp } from './clamp';

/** Shelf nesting for flat patterns / cutting blanks (multi-sheet). */
export function nestParts(input: {
  parts: NestingPart[];
  sheetWidthMm: number;
  sheetHeightMm: number;
  spacingMm?: number | undefined;
  marginMm?: number | undefined;
}): NestingResult {
  const spacing = clamp(input.spacingMm ?? 3, 0, 100);
  const margin = clamp(input.marginMm ?? 5, 0, 100);
  const usableW = input.sheetWidthMm - margin * 2;
  const usableH = input.sheetHeightMm - margin * 2;
  const expanded = input.parts.flatMap((part) =>
    Array.from({ length: Math.max(1, Math.round(part.quantity ?? 1)) }, () => part),
  );
  const sorted = [...expanded].sort(
    (a, b) => Math.max(b.widthMm, b.heightMm) - Math.max(a.widthMm, a.heightMm),
  );
  const placements: NestingResult['placements'] = [];
  const unplaced: string[] = [];
  let sheet = 0;
  let shelfY = margin;
  let shelfHeight = 0;
  let cursorX = margin;
  for (const part of sorted) {
    const orientations = [{ w: part.widthMm, h: part.heightMm, rotated: false }];
    if (part.allowRotate !== false && part.widthMm !== part.heightMm)
      orientations.push({ w: part.heightMm, h: part.widthMm, rotated: true });
    let placed = false;
    for (let attempt = 0; attempt < 3 && !placed; attempt++) {
      for (const orientation of orientations) {
        if (orientation.w > usableW || orientation.h > usableH) continue;
        if (cursorX + orientation.w > margin + usableW + 1e-9) continue;
        if (shelfY + Math.max(shelfHeight, orientation.h) > margin + usableH + 1e-9) continue;
        placements.push({
          partId: part.id,
          sheet,
          x: cursorX,
          y: shelfY,
          widthMm: orientation.w,
          heightMm: orientation.h,
          rotated: orientation.rotated,
        });
        cursorX += orientation.w + spacing;
        shelfHeight = Math.max(shelfHeight, orientation.h);
        placed = true;
        break;
      }
      if (placed) break;
      if (attempt === 0) {
        // New shelf on the same sheet.
        shelfY += shelfHeight + spacing;
        shelfHeight = 0;
        cursorX = margin;
      } else if (attempt === 1) {
        sheet++;
        shelfY = margin;
        shelfHeight = 0;
        cursorX = margin;
      }
    }
    if (!placed) unplaced.push(part.id);
  }
  const sheetsUsed = placements.length > 0 ? Math.max(...placements.map((p) => p.sheet)) + 1 : 0;
  const placedArea = placements.reduce((sum, p) => sum + p.widthMm * p.heightMm, 0);
  return {
    sheetWidthMm: input.sheetWidthMm,
    sheetHeightMm: input.sheetHeightMm,
    placements,
    sheetsUsed,
    utilisation:
      sheetsUsed > 0 ? placedArea / (sheetsUsed * input.sheetWidthMm * input.sheetHeightMm) : 0,
    unplaced,
  };
}

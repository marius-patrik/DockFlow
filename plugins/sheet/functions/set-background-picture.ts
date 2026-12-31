import { pickSheet } from '@dockflow/lib/sheet-page-setup-pick-sheet';
import { base64ByteLength } from './base64-byte-length';
import type { SheetWorkbook } from './sheet-model';
import type { SheetBackgroundPicture } from './sheet-page-setup';
import { clone } from './sheet-page-setup-clone';
import { validateBackgroundPicture } from './validate-background-picture';

/**
 * Set (picture given) or clear (null) the sheet background picture
 * (Page Layout > Background / Delete Background). Screen only: it
 * tiles behind the grid and never prints.
 */
export function setBackgroundPicture(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    picture: SheetBackgroundPicture | null;
  },
): {
  workbook: SheetWorkbook;
  backgroundPicture: { name: string; mediaType: string; bytes: number } | null;
} {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (options.picture === null) {
    delete sheet.pageSetup.backgroundPicture;
    return { workbook: next, backgroundPicture: null };
  }
  const picture = validateBackgroundPicture(options.picture);
  sheet.pageSetup.backgroundPicture = picture;
  return {
    workbook: next,
    backgroundPicture: {
      name: picture.name,
      mediaType: picture.mediaType,
      bytes: base64ByteLength(picture.dataBase64),
    },
  };
}

import { sheetHostState } from './sheet-host-state';
import type { SheetHost } from './sheet-host-types';

/** The registered sheet host, or the signed-out defaults. */
export function getSheetHost(): SheetHost {
  return sheetHostState.host;
}

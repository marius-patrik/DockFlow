import { sheetHostState } from './sheet-host-state';
import type { SheetHost } from './sheet-host-types';

/** Register (merge) the client sheet host. Called by the client glue
 * before the panel module loads. */
export function registerSheetHost(partial: Partial<SheetHost>): void {
  sheetHostState.host = { ...sheetHostState.host, ...partial };
}

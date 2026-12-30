import { getShellHost } from './get-shell-host';

/** Enter or leave shell layout edit mode. */
export function setShellEditMode(edit: boolean): void {
  getShellHost().setShellEditMode(edit);
}

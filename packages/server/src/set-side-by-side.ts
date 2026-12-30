import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { arrangeWindows } from './arrange-windows';

export function setSideBySide(
  workbook: SheetWorkbook,
  input: { enabled: boolean; synchronousScrolling?: boolean | undefined },
) {
  const visible = workbook.windows.filter((w) => !w.hidden);
  for (const win of visible) {
    win.sideBySide = input.enabled;
    win.synchronousScrolling = input.enabled && (input.synchronousScrolling ?? true);
  }
  if (input.enabled) arrangeWindows(workbook, { layout: 'vertical' });
  return { workbook, windows: workbook.windows };
}

import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function arrangeWindows(
  workbook: SheetWorkbook,
  input: { layout: 'tiled' | 'horizontal' | 'vertical' | 'cascade' },
) {
  const visible = workbook.windows.filter((w) => !w.hidden);
  visible.forEach((win, i) => {
    if (input.layout === 'horizontal')
      Object.assign(win, {
        x: 0,
        y: (100 / visible.length) * i,
        width: 100,
        height: 100 / visible.length,
      });
    else if (input.layout === 'vertical')
      Object.assign(win, {
        x: (100 / visible.length) * i,
        y: 0,
        width: 100 / visible.length,
        height: 100,
      });
    else if (input.layout === 'cascade')
      Object.assign(win, { x: (i % 8) * 4, y: (i % 8) * 4, width: 72, height: 72 });
    else {
      const cols = Math.ceil(Math.sqrt(visible.length));
      const rows = Math.ceil(visible.length / cols);
      Object.assign(win, {
        x: (100 / cols) * (i % cols),
        y: (100 / rows) * Math.floor(i / cols),
        width: 100 / cols,
        height: 100 / rows,
      });
    }
  });
  return { workbook, windows: workbook.windows };
}

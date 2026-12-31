import type { SheetTheme } from '@dockflow/lib/sheet/sheet-model/workbook-schemas';

export const officeTheme = (): SheetTheme => ({
  name: 'Office',
  colors: {
    lt1: '#ffffff',
    dk1: '#000000',
    lt2: '#e7e6e6',
    dk2: '#44546a',
    accent1: '#4472c4',
    accent2: '#ed7d31',
    accent3: '#a5a5a5',
    accent4: '#ffc000',
    accent5: '#5b9bd5',
    accent6: '#70ad47',
    hlink: '#0563c1',
    folHlink: '#954f72',
  },
  majorFont: 'Calibri Light',
  minorFont: 'Calibri',
  effects: 'office',
});

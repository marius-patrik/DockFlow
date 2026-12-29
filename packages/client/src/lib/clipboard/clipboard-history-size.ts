import { clipboardSetting } from './clipboard-setting';

export function clipboardHistorySize(): number {
  const size = clipboardSetting<number>('clipboard.historySize', 100);
  return typeof size === 'number' && size >= 0 ? Math.min(size, 1000) : 100;
}

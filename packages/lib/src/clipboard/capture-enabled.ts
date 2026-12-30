import { clipboardSetting } from './clipboard-setting';

export function captureEnabled(): boolean {
  return clipboardSetting<boolean>('clipboard.capture', true) !== false;
}

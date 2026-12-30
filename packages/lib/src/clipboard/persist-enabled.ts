import { clipboardSetting } from './clipboard-setting';

export function persistEnabled(): boolean {
  return clipboardSetting<boolean>('clipboard.persist', true) !== false;
}

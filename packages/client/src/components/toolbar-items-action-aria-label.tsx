import type { ToolbarAction } from '@/lib/toolbar';

export function actionAriaLabel(item: ToolbarAction): string | undefined {
  return item.disabled && item.disabledReason ? `${item.label}. ${item.disabledReason}` : undefined;
}

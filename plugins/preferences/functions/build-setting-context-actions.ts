import type { ToolbarAction } from '@dockflow/lib/toolbar';

/**
 * Context-menu actions for one setting row (UX §2 three ways): reset
 * to default — disabled with its reason when already at the default —
 * and copy the setting key. Labels arrive localised from the caller.
 */
export function buildSettingContextActions(input: {
  key: string;
  modified: boolean;
  resetLabel: string;
  alreadyDefaultLabel: string;
  copyKeyLabel: string;
  onReset: (key: string) => void;
  onCopyKey: (key: string) => void;
}): ToolbarAction[] {
  return [
    {
      id: 'setting.reset',
      label: input.resetLabel,
      disabled: !input.modified,
      disabledReason: input.modified ? undefined : input.alreadyDefaultLabel,
      onSelect: () => input.onReset(input.key),
    },
    {
      id: 'setting.copy-key',
      label: input.copyKeyLabel,
      onSelect: () => input.onCopyKey(input.key),
    },
  ];
}

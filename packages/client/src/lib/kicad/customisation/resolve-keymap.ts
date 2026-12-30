import {
  type KeymapPreset,
  PCB_COMMANDS,
  type ResolvedBinding,
  validateBinding,
} from './pcb-commands';

/** Resolve the full keymap: preset defaults with user overrides on top. */
export function resolveKeymap(
  preset: KeymapPreset,
  overrides: Record<string, string> = {},
): ResolvedBinding[] {
  return PCB_COMMANDS.map((command) => {
    const override = overrides[command.id];
    if (override !== undefined) {
      return {
        commandId: command.id,
        label: command.label,
        editor: command.editor,
        binding: validateBinding(override) ? override : '',
        source: override === '' ? ('unbound' as const) : ('override' as const),
      };
    }
    const binding = preset === 'kicad' ? command.kicadBinding : command.dockflowBinding;
    return {
      commandId: command.id,
      label: command.label,
      editor: command.editor,
      binding,
      source: binding === '' ? ('unbound' as const) : ('preset' as const),
    };
  });
}

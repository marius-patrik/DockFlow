/**
 * JSON Schema (draft 2020-12) for Dockflow's keybindings.json
 * document — the same rules `parseKeybindingsJson` enforces, for
 * external editors and tooling.
 */
export const keybindingsJsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'dockflow://schemas/keybindings.json',
  title: 'Dockflow keybindings',
  description:
    'User keybinding layer in VS Code keybindings.json format. Entries apply in order over profile/default bindings; a command prefixed with "-" removes that binding.',
  type: 'array',
  maxItems: 2000,
  items: {
    type: 'object',
    required: ['key', 'command'],
    additionalProperties: false,
    properties: {
      key: {
        type: 'string',
        description:
          'Key or chord, e.g. "ctrl+shift+p" or "ctrl+k ctrl+s". ctrl/cmd/meta/win all mean the platform modifier.',
        pattern: '^\\S+( \\S+)?$',
      },
      command: {
        type: 'string',
        description: 'Command id, or "-commandId" to remove a binding.',
        minLength: 1,
      },
      when: {
        type: 'string',
        description:
          'When-clause over context keys, e.g. "editorTextFocus && !inputFocus".',
      },
      args: {
        description: 'Accepted for VS Code compatibility; Dockflow commands take no arguments.',
      },
    },
  },
} as const;

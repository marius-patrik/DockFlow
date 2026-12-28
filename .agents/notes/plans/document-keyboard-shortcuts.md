# Document keyboard shortcuts (Word parity §19) — contract

Canonical catalogue: `src/lib/document/keyboard-shortcuts.ts` — every §19
command as data `{id, category, binding, labels{en,cs,sk}, native}`.
Ids are `document.<slug>`; bindings use the shell registry format
(`mod+shift+w`, `f12`, `alt+f4`) where `mod` is Ctrl on Windows/Linux
and Cmd on macOS, so one catalogue serves both platforms and
`formatShortcutBinding(binding, platform)` renders the platform label.

Adjustability: commands register in the shell keybinding registry
(`src/lib/keybindings.ts`) without handlers, so Settings → Keybindings
lists, rebinds, removes and resets them through
`keybindings.overrides` with its conflict detection. The editor owns
dispatch: a capture-phase keydown listener on the editor DOM resolves
the pressed binding against catalogue + overrides + the active
template layer and runs the command, stopping propagation so Tiptap
keymaps and shell commands never double-fire. `native` commands
(arrows, Home/End, clipboard, Tab in tables, …) keep the browser/
Tiptap behaviour while their binding is the Word default and are
dispatched by the editor only when rebound.

Per-template layer: `localStorage dockflow-document-shortcut-templates`
holds `{active, templates: {name: {commandId: binding}}}`; the active
template's assignments merge over the settings overrides. Empty-string
binding = removed. The Shortcuts bar (`DocumentShortcutsBar`) is the
Word "Customize Keyboard" dialog equivalent: search, category filter,
capture-to-assign, remove, reset one/all, conflict warning with
steal-or-keep resolution, template picker, Windows/macOS label toggle,
ribbon keytip preview, and print key assignments.

Ribbon keytips: `keytipsFor(labels)` assigns each ribbon tab/command a
unique keytip sequence; Alt in the editor toggles the keytip overlay
state consumed by the toolbar, F6 cycles panes, Ctrl+F1 collapses the
ribbon (toolbar visibility setting).

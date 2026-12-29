# VS Code slice 9 remainder — when-clause keybindings

Contract for general when-clause support in the keybinding registry
(parity §16). This is a general customisation capability: every
profile and every user keymap can gate a binding on context, exactly
like VS Code's `when` field. No profile special cases.

## Expression language

`packages/client/src/lib/keybinding-when/` (one function per file) parses and
evaluates the VS Code when-clause subset Dockflow supports:

- bare context key: `editorTextFocus`
- negation: `!inputFocus`
- conjunction / disjunction / grouping: `a && (b || c)`
  (`&&` binds tighter than `||`, as in VS Code)
- equality: `activePanelId == 'terminal'`, `!=` likewise; values are
  single-quoted strings, numbers, `true` / `false`
- regex match: `activePanelId =~ /^editor:/` (optional flags)
- membership: `'terminal' in openPanelIds` — the right side is a
  context key holding an array (VS Code semantics)

Unknown keys evaluate as undefined (falsy). A malformed expression
never throws at keydown time: it evaluates false and the editor
surfaces the parse error. Empty / absent clause means always true.

## Context keys

A module-level registry (`setContextKey`, `getContextKeys`) any
surface can publish into. The shell publishes, on every keydown
(cheap, always current):

- `sideBarVisible`, `panelVisible` (secondary panel),
  `auxiliaryBarVisible` (secondary sidebar), `statusBarVisible`,
  `titleBarVisible`, `zenMode`
- `activePanelId` (string), `openPanelIds` (string array)
- `editorTextFocus` (focus inside Monaco), `inputFocus` (focus in an
  input / textarea / contenteditable), `terminalFocus` (focus inside
  the xterm surface)

Panels may publish more keys through the same registry.

## Persistence

- `keybindings.whenClauses`: `{commandId: whenExpression}` settings
  record, theme-managed like `keybindings.overrides` — a profile's
  `keybindings.json` layer ships it, layers merge per command, the
  user layer diffs per command (deleting a stack clause diffs as an
  empty string, which clears it), snapshots/profile buckets carry it,
  save-current-as-profile captures it, profile diff lists it.
- A command may also declare a default `whenClause` at registration;
  the settings record overrides it per command (empty string clears).
- The existing function gate (`KeyCommand.when`, PCB sub-editors)
  keeps working alongside: both must pass.

## Behaviour

- A binding whose when-clause is false never consumes the key; the
  next command bound to the same key whose clause passes runs. This
  is what makes one key mean different things per context.
- Chord prefixes respect clauses the same way.
- Conflict detection: two commands sharing a binding conflict only
  when their clauses can both be true — identical clauses, or either
  side unconditional, conflict; provably disjoint clauses (one is the
  negation of the other, or `key == 'a'` vs `key == 'b'`) do not.
  The editor's duplicate warning uses the same rule.
- Keybindings editor: each row shows its when-clause (editable,
  validated live with the parse error shown), a copy-command-id
  button, and search filters by command id / label / category /
  binding / when-clause text.

## Verification

Unit tests for the parser/evaluator (precedence, negation, equality,
regex, membership, malformed input), the registry gating (same key,
disjoint clauses, chord prefix), conflict disjointness, and the
theme-stack merge/diff of `keybindings.whenClauses`.

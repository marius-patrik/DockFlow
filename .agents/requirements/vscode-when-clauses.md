# VS Code slice 9 remainder — when-clause keybindings <!-- req:vscode-when-clauses-0001 -->

Preserved contract detail (former plan: vscode-when-clauses.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-when-clauses-0002 -->

Contract for general when-clause support in the keybinding registry <!-- req:vscode-when-clauses-0003 -->
(parity §16). This is a general customisation capability: every
profile and every user keymap can gate a binding on context, exactly
like VS Code's `when` field. No profile special cases.

## Expression language <!-- req:vscode-when-clauses-0004 -->

`packages/client/src/lib/keybinding-when/` (one function per file) parses and <!-- req:vscode-when-clauses-0005 -->
evaluates the VS Code when-clause subset Dockflow supports:

- bare context key: `editorTextFocus` <!-- req:vscode-when-clauses-0006 -->
- negation: `!inputFocus` <!-- req:vscode-when-clauses-0007 -->
- conjunction / disjunction / grouping: `a && (b || c)` <!-- req:vscode-when-clauses-0008 -->
  (`&&` binds tighter than `||`, as in VS Code)
- equality: `activePanelId == 'terminal'`, `!=` likewise; values are <!-- req:vscode-when-clauses-0009 -->
  single-quoted strings, numbers, `true` / `false`
- regex match: `activePanelId =~ /^editor:/` (optional flags) <!-- req:vscode-when-clauses-0010 -->
- membership: `'terminal' in openPanelIds` — the right side is a <!-- req:vscode-when-clauses-0011 -->
  context key holding an array (VS Code semantics)

Unknown keys evaluate as undefined (falsy). A malformed expression <!-- req:vscode-when-clauses-0012 -->
never throws at keydown time: it evaluates false and the editor
surfaces the parse error. Empty / absent clause means always true.

## Context keys <!-- req:vscode-when-clauses-0013 -->

A module-level registry (`setContextKey`, `getContextKeys`) any <!-- req:vscode-when-clauses-0014 -->
surface can publish into. The shell publishes, on every keydown
(cheap, always current):

- `sideBarVisible`, `panelVisible` (secondary panel), <!-- req:vscode-when-clauses-0015 -->
  `auxiliaryBarVisible` (secondary sidebar), `statusBarVisible`,
  `titleBarVisible`, `zenMode`
- `activePanelId` (string), `openPanelIds` (string array) <!-- req:vscode-when-clauses-0016 -->
- `editorTextFocus` (focus inside Monaco), `inputFocus` (focus in an <!-- req:vscode-when-clauses-0017 -->
  input / textarea / contenteditable), `terminalFocus` (focus inside
  the xterm surface)

Panels may publish more keys through the same registry. <!-- req:vscode-when-clauses-0018 -->

## Persistence <!-- req:vscode-when-clauses-0019 -->

- `keybindings.whenClauses`: `{commandId: whenExpression}` settings <!-- req:vscode-when-clauses-0020 -->
  record, theme-managed like `keybindings.overrides` — a profile's
  `keybindings.json` layer ships it, layers merge per command, the
  user layer diffs per command (deleting a stack clause diffs as an
  empty string, which clears it), snapshots/profile buckets carry it,
  save-current-as-profile captures it, profile diff lists it.
- A command may also declare a default `whenClause` at registration; <!-- req:vscode-when-clauses-0021 -->
  the settings record overrides it per command (empty string clears).
- The existing function gate (`KeyCommand.when`, PCB sub-editors) <!-- req:vscode-when-clauses-0022 -->
  keeps working alongside: both must pass.

## Behaviour <!-- req:vscode-when-clauses-0023 -->

- A binding whose when-clause is false never consumes the key; the <!-- req:vscode-when-clauses-0024 -->
  next command bound to the same key whose clause passes runs. This
  is what makes one key mean different things per context.
- Chord prefixes respect clauses the same way. <!-- req:vscode-when-clauses-0025 -->
- Conflict detection: two commands sharing a binding conflict only <!-- req:vscode-when-clauses-0026 -->
  when their clauses can both be true — identical clauses, or either
  side unconditional, conflict; provably disjoint clauses (one is the
  negation of the other, or `key == 'a'` vs `key == 'b'`) do not.
  The editor's duplicate warning uses the same rule.
- Keybindings editor: each row shows its when-clause (editable, <!-- req:vscode-when-clauses-0027 -->
  validated live with the parse error shown), a copy-command-id
  button, and search filters by command id / label / category /
  binding / when-clause text.

## Verification <!-- req:vscode-when-clauses-0028 -->

Unit tests for the parser/evaluator (precedence, negation, equality, <!-- req:vscode-when-clauses-0029 -->
regex, membership, malformed input), the registry gating (same key,
disjoint clauses, chord prefix), conflict disjointness, and the
theme-stack merge/diff of `keybindings.whenClauses`.

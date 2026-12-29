# UX programme phase 6 — shortcut conflict resolution

Contract for the phase-6 slice of `.agents/notes/UX-IMPROVEMENTS.md` (§8 P1
shortcut conflicts). Positive statements of what the system does.
Styling/UX is the priority programme (Patrik 2026-12-27); everything
works through the shared keybinding registry and settings overrides
with no profile special cases.

## Conflict detection

- Rebinding a command to a binding another command already holds
  pauses capture and presents a resolution surface naming the binding
  and every conflicting command, instead of silently refusing.
- Commands that currently share a binding (however they got there:
  defaults, profile layers, imported settings) carry a visible
  duplicate marker in the keybindings list naming the other command,
  so pre-existing conflicts are discoverable without rebinding.

## Resolution

- **Replace**: the new binding is assigned and each conflicting
  command is unbound (explicit empty override, so defaults and
  profile layers cannot resurrect the conflict).
- **Swap** (offered when exactly one command conflicts and the
  command being rebound currently holds a binding): the two commands
  exchange bindings.
- **Press different keys**: capture resumes for the same command.
- **Cancel**: nothing changes.
- Resolution writes one `keybindings.overrides` update, so it
  persists localStorage + Postgres per account like every rebind.
- Pure override computation lives in
  `src/lib/keybinding-conflict/` (one function per file):
  `resolveBindingConflict` for replace/swap,
  `findDuplicateBindings` for the list markers.

## Verification

- `.dev/tests/unit/keybinding-conflict.test.ts`: replace unbinds every
  conflict, swap exchanges, inputs are not mutated, duplicate
  detection groups shared bindings and ignores unbound commands.

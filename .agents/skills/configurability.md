---
title: Configurability
canonical: .agents/skills/configurability.md
self-maintaining: true
---

# Configurability

Everything is configurable. Every value that shapes appearance or
behaviour lives in shared design tokens and settings, adjustable and
persisted, so changing it in one place changes it everywhere.

Nothing hardcoded means no literal appearance or behaviour value in
component code. The value comes from a token or a setting, with a
default, adjustable by the user, and persisted. A literal is allowed
only where the value is not appearance or behaviour at all, such as
a protocol constant or a mathematical identity.

How to apply it:

- Every UI element the maintainer mentions becomes fully adjustable:
  through settings, by dragging, through its context menu, and
  persisted across sessions. Never hardcode the mentioned element
  and call the mention done.
- One token or setting is applied identically on every surface.
  Consistency is one shared value everywhere, not one fixed look
  repeated by copy. Sizes, spacing, radii, colours, motion,
  keybindings and placements all resolve through the shared tokens
  and the settings schema; there are no per-surface literals and no
  special-case branches for a profile or a person. If a look needs
  something new, add a general option usable by all.
- A setting that changes nothing is a dead-setting bug and is fixed
  in the same change that finds it. Every setting in the schema is
  wired to the surfaces it names, and removing a surface removes or
  rewires its settings in the same change.
- Customisation is discoverable: the control lives where the user
  is looking, in Preferences or Appearance as appropriate, in the
  element's context menu, and by direct manipulation where the
  element can be dragged or resized.
- Defaults are design choices, not constants: a default is the
  token's or setting's initial value, and changing the default
  changes every surface that has not overridden it.
- Named exception classes, and only these: derived tokens
  (values computed from a canonical token, such as the spacing
  multiples and the exactly-three icon-size tokens — the
  canonical token stays adjustable and the derived set stays
  closed), protocol and mathematical constants, and governance
  constants (capacity caps, status vocabulary, branch rules),
  which are maintainer decisions recorded in governance, not
  user settings. Anything outside these classes that shapes
  appearance or behaviour is configurable.

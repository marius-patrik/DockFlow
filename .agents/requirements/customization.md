# Customisation requirements

Everything configurable through general mechanisms: every visual or
behavioural value is a setting or theme variable, applied identically
on every surface, with no profile or person special cases. A setting
that changes nothing, or a style applied on only some surfaces, is a
dead-setting bug. Schema is `settings.yaml`; user-visible surfaces are
Appearance (all appearance settings) and Preferences. Remaining
rework is BACKLOG under the freeze; defect counts are zero in CI with
no ratchets, baselines, or budgets.

General options still to complete:

- Type scale registration with weight/tracking inputs; chrome
  dimensions in rem, registered in the theme editor.
- Shared resizable panel sidebar with persisted per-panel width.
- Icon size and stroke through the three shared icon tokens
  ([appearance.md](appearance.md)) everywhere.
- Registry-generated CSS defaults, with profile variables checked
  against the registry.
- Per-panel chrome colour through theme variables for every editor
  panel, including a PCB colour-scheme settings layer.
- Semantic colour utilities everywhere; no palette classes bypassing
  profiles.
- Menubar as data; start-panel options from the panel registry.
- Fonts, editor cursor, motion scale, panel status items,
  notification placement/duration, and per-app Preferences sections
  as general settings/profile layers; built-in profiles demonstrate
  their namesakes as data.

# Customisation requirements <!-- req:customization-0001 -->

Everything configurable through general mechanisms: every visual or <!-- req:customization-0002 -->
behavioural value is a setting or theme variable, applied identically
on every surface, with no profile or person special cases. A setting
that changes nothing, or a style applied on only some surfaces, is a
dead-setting bug. Schema is `settings.yaml`; user-visible surfaces are
Appearance (all appearance settings) and Preferences. Remaining
rework is BACKLOG under the freeze; defect counts are zero in CI with
no ratchets, baselines, or budgets.

General options still to complete: <!-- req:customization-0003 -->

- Type scale registration with weight/tracking inputs; chrome <!-- req:customization-0004 -->
  dimensions in rem, registered in the theme editor.
- Shared resizable panel sidebar with persisted per-panel width. <!-- req:customization-0005 -->
- Icon size and stroke through the three shared icon tokens <!-- req:customization-0006 -->
  ([appearance.md](appearance.md)) everywhere.
- Registry-generated CSS defaults, with profile variables checked <!-- req:customization-0007 -->
  against the registry.
- Per-panel chrome colour through theme variables for every editor <!-- req:customization-0008 -->
  panel, including a PCB colour-scheme settings layer.
- Semantic colour utilities everywhere; no palette classes bypassing <!-- req:customization-0009 -->
  profiles.
- Menubar as data; start-panel options from the panel registry. <!-- req:customization-0010 -->
- Fonts, editor cursor, motion scale, panel status items, <!-- req:customization-0011 -->
  notification placement/duration, and per-app Preferences sections
  as general settings/profile layers; built-in profiles demonstrate
  their namesakes as data.

# Styling §W — layer diff view + profile export completeness

Contract (2026-12-27). Checklist: `.agents/notes/requirements/styling-engine.md` §W.

## Behaviour

Settings → Profiles gains a **What it changes** section. The target is
the active stack (default) or any one profile (its manifest layers in
stack order). The view lists every setting whose resolved value differs
from the schema/extra defaults — key, default → value, and the layer
that last set it — with a text filter. Layers that also set the key
earlier in the stack are named, so overrides inside the stack are
visible, not just the net result. A target that changes nothing says so.

Merged keys diff per subkey, matching how resolution merges them:
`appearance.themeVars` per mode per variable,
`appearance.panelIconMappings` / `appearance.fileIconMappings` per
target, `general.contextMenu` per target plus its custom actions.
Every other key diffs as a whole value. A key a later layer returns to
the default drops out of the net diff.

## Pure logic

`packages/client/src/lib/profile-diff/build-profile-diff.ts` — layers (in stack order,
with profile id, kind, label, settings) plus the defaults record in,
sorted diff entries out. No profile identity is consulted; any stack
of layers diffs the same way. `format-diff-value.ts` renders a value
for display (strings bare, everything else compact JSON, absent as
`—`). Defaults come from theme-stack's schema defaults overlaid with
its non-schema extra defaults, exported for this consumer.

## Export completeness

Profile export is the folder shape (`profileFolderFiles` →
`profileFromFiles`). A unit test round-trips a profile carrying dock
and rail settings (`general.pinnedDock*`, `general.activityBar*`,
`general.pinnedPlacement`) plus theme vars, and asserts every
dock/rail key is theme-managed, so a future dock setting cannot
silently fall out of profiles.

No new dependencies, settings, vars, or server procedures. Client-only.

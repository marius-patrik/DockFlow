# Plugins tree — plan only

Status: **plan only** (Patrik, 2026-12-28). No `plugins/` directory and
no plugin runtime exist in the repo today; nothing in README/PRD/AGENTS
may claim otherwise. Per-app declarative plugin surfaces already built
inside apps (e.g. KiCad ActionPlugin, Document protection plugin) are
app features, not this tree.

## Intent

A top-level `plugins/` tree holding first-party and third-party plugin
packages that extend Dockflow through the same contribution systems
humans and agents use (toolbar, context menu, keybindings, omnibar,
panel registry) and the whole-app MCP API — no bespoke per-plugin
plumbing, no profile/person special cases.

## Open contract questions (decide before building)

- Manifest format and discovery (resource-pack-style folder? VS Code
  extension format compatibility, as with language packs?).
- Permission model: which MCP/API scopes a plugin may request, and the
  confirmation gates for destructive/secret tools.
- Sandboxing and lifecycle (install/enable/disable/update/remove),
  versioning against the app version, and signing/provenance.
- Licence interplay: plugins distributed with or for Dockflow under
  AGPL-3.0-only; third-party plugin licence terms.

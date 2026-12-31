# Improvements — current candidates <!-- req:improvements-0001 -->

GitHub issues are the canonical queue, one task per issue. <!-- req:improvements-0002 -->
This file keeps only improvement candidates that
are not yet issues; when one starts, it becomes an issue (plus a
plan/contract in `.agents/plans/` where needed) and leaves here.

Governing constraints for every candidate: everything configurable <!-- req:improvements-0003 -->
through general mechanisms, no profile/person special cases,
server-side processing, whole app API as MCP, Agent and
Preferences/Appearance naming, global toolbar + omnibar layout
(location selector part of the omnibar in the titlebar, then the
global toolbar; app search inputs are a separate preference),
direct-push `dev`, CI green with defect counts at zero and no
budgets/baselines/ratchets — measure and report real numbers.

## Candidates (not yet issues, in rough order) <!-- req:improvements-0004 -->

1. **Customisation matrix completion.** Fonts, editor cursor, motion <!-- req:improvements-0005 -->
   scale, panel status items, notification placement/duration and
   per-app Preferences sections as general settings/profile layers;
   built-in profiles demonstrate their namesakes as data. Detail:
   `.agents/requirements/customization.md` rework list.
2. **Panel-state contract.** One `definePanel({empty, loading, <!-- req:improvements-0006 -->
   error})` shape: skeletons with `role="status"`, empty states with
   one primary action + keybinding, errors with cause + Retry + Copy
   details; verify forces each state headlessly.
3. **Toolbar/omnibar/tab-bar customisation parity** with the context <!-- req:improvements-0007 -->
   menu: hide/rename/reorder/regroup + custom actions as profile
   layers, Preferences editor reusing the context-menu machinery.
4. **One command registry.** Every action registers once <!-- req:improvements-0008 -->
   `{id, label, category, icon, binding?, when, run}`; toolbar,
   context menu, palette, omnibar and keybindings editor render from
   it. Plan: `.agents/plans/command-registry.md`.
5. **God-file splits** per `.agents/requirements/code-quality.md`, one <!-- req:improvements-0009 -->
   panel/domain per change when next touched.
6. **Single-source docs.** Rules in `.agents/AGENTS.md`, product in <!-- req:improvements-0010 -->
   `.agents/PRD.md`, contracts in `.agents/requirements/`, decisions in
   `.agents/decisions/`, requirements in `.agents/requirements/`,
   plans in `.agents/plans/`, templates in `.agents/templates/`, and
   the queue in GitHub issues; artefacts state current facts/next
   actions and link instead of restating. Audited by reading, not
   string gates.

Dependency choices are discussed with the maintainer before adding libraries. <!-- req:improvements-0011 -->

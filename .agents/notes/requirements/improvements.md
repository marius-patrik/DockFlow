# Improvements — current candidates

`.agents/PLAN.md` is the canonical queue: TODO holds the freeze work
(first-success human run), everything else is BACKLOG until TODO is
zero and the maintainer has tested the client, and DECISIONS holds
approval-gated rows. This file keeps only improvement candidates that
are not yet PLAN rows; when one starts, it becomes a PLAN row (plus a
plan/contract in `.agents/notes/plans/` where needed) and leaves here.

Governing constraints for every candidate: everything configurable
through general mechanisms, no profile/person special cases,
server-side processing, whole app API as MCP, Agent and
Preferences/Appearance naming, global toolbar + omnibar layout
(location selector part of the omnibar in the titlebar, then the
global toolbar; app search inputs are a separate preference),
direct-push `dev`, CI green with defect counts at zero and no
budgets/baselines/ratchets — measure and report real numbers.

## Candidates (BACKLOG, in rough order)

1. **Customisation matrix completion.** Fonts, editor cursor, motion
   scale, panel status items, notification placement/duration and
   per-app Preferences sections as general settings/profile layers;
   built-in profiles demonstrate their namesakes as data. Detail:
   `.agents/notes/requirements/customization.md` rework list.
2. **Panel-state contract.** One `definePanel({empty, loading,
   error})` shape: skeletons with `role="status"`, empty states with
   one primary action + keybinding, errors with cause + Retry + Copy
   details; verify forces each state headlessly.
3. **Toolbar/omnibar/tab-bar customisation parity** with the context
   menu: hide/rename/reorder/regroup + custom actions as profile
   layers, Preferences editor reusing the context-menu machinery.
4. **One command registry.** Every action registers once
   `{id, label, category, icon, binding?, when, run}`; toolbar,
   context menu, palette, omnibar and keybindings editor render from
   it. Plan: `.agents/notes/plans/command-registry.md`.
5. **God-file splits** per `.agents/notes/requirements/code-quality.md`, one
   panel/domain per change when next touched.
6. **Single-source docs.** Rules in `.agents/AGENTS.md`, product in
   `.agents/PRD.md`, contracts in `.agents/notes/requirements/`, decisions in
   `.agents/notes/decisions/`, requirements in `.agents/notes/requirements/`,
   plans in `.agents/notes/plans/`, templates in `.agents/templates/`, and
   the queue in `.agents/PLAN.md`; artefacts state current facts/next
   actions and link instead of restating. Audited by reading, not
   string gates.

Dependency choices are discussed with the maintainer before adding libraries.

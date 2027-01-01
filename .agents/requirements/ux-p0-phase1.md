# UX P0 phase 1 — plan + contract <!-- req:ux-p0-phase1-0001 -->

Preserved contract detail (former plan: ux-p0-phase1.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-p0-phase1-0002 -->

Scope (.agents/requirements/ux.md §1, §5, §8): first-run welcome + <!-- req:ux-p0-phase1-0003 -->
guided setup checklist on the empty workspace, `html lang` following
i18n, one `<main>` landmark + skip link, integer type scale, ≥24px
targets in the shell.

## Contract <!-- req:ux-p0-phase1-0004 -->

- Empty workspace is the launchpad: welcome line, value proposition, <!-- req:ux-p0-phase1-0005 -->
  three try-first actions (Files, Chat, Document), sign-in with reason
  when signed out, and a setup checklist (account → profile/theme →
  GitHub → AI provider → first file/chat/document). Each step
  deep-links to its surface; clicking a step marks it visited.
  Progress + dismissal persist in localStorage
  (`dockflow.setup-checklist.v1`: `{ done: string[], dismissed: boolean }`),
  survive reload and sign-in; account step completes automatically
  when a session exists. Dismissed checklist leaves a quiet
  "Setup checklist" re-open button on the empty workspace.
- `document.documentElement.lang` always equals the active i18n <!-- req:ux-p0-phase1-0006 -->
  locale (set on init and on every `languageChanged`).
- Exactly one `<main>` (the Dockview area, `id="main-content"`, <!-- req:ux-p0-phase1-0007 -->
  focusable); panels and the sidebar inset use `<section>`/`<div>`.
  First focusable element is a skip link to `#main-content`, visible
  on focus.
- Type scale is integer px at the default 14px root and scales with <!-- req:ux-p0-phase1-0008 -->
  `appearance.fontSize`: xs 12, sm 13, base 14, lg 16, xl 20, 2xl 24
  (Tailwind `--text-*` tokens as `calc(N / 14 * 1rem)`). Minimum UI
  text 12px in first-party shell code.
- Interactive shell targets are ≥24px in both dimensions <!-- req:ux-p0-phase1-0009 -->
  (`[data-slot='button']` floor; tab close and icon buttons included).

Verification: headless DOM audit (lang, landmark count, skip link, <!-- req:ux-p0-phase1-0010 -->
font sizes, target sizes) + screenshot of the empty workspace,
signed out; typecheck + biome on touched files.

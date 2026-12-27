# ChatGPT profile exact-match

Goal (Patrik 2026-12-27): the ChatGPT profile looks like ChatGPT —
sidebar, composer, colours, typography, spacing — the same exact-match
test as the VS Code profile (`docs/plans/vscode-profile.md`). Hard rule:
everything through the customisation system, no profile special-case
components or `if (profile === …)` branches. Anything the system cannot
express becomes a general customisation capability usable by all profiles.

## Reference (ChatGPT web, dark / light)

- Main surface `#212121` / `#ffffff`, text `#ececec` / `#0d0d0d`,
  secondary text `#b4b4b4` / `#5d5d5d`.
- Sidebar `#171717` / `#f9f9f9`, 260px, nav/conversation rows 36px,
  14px text, 10px radius, hover/active `#212121` / `#ececec`,
  section labels 12px secondary.
- Header: minimal, main-surface colour, no status bar, no menubar.
- Message column 768px centred; text 16px / 1.75 line height;
  user bubble `#2f2f2f` / `#f4f4f4`, 24px radius, right aligned,
  assistant plain full column width.
- Composer: 768px centred pill, `#2f2f2f` / `#ffffff`,
  28px radius, subtle border + shadow, 16px text,
  circular send button (white on dark / black on light).
- Font: system sans stack (Söhne-like fallback chain), mono ui-monospace.
- Accent green `#10a37f` only for focus/selection details; primary
  buttons are monochrome white/black.

## General capabilities this profile requires

1. `hiddenRegions` honoured for the sidebar region (already typed for
   titlebar/statusbar; AppSidebar now renders nothing outside shell
   layout edit mode), so the chat conversations sidebar is the one
   sidebar, exactly like ChatGPT. Elements stay placed and reappear
   when unhidden.
2. Chat theme variables (group `Chat` in `src/lib/theme.ts`, defaults
   in `src/index.css` reproducing the previous look): column width,
   message font size/line height, user-bubble background/radius/
   padding/max-width, composer background/border/radius/shadow,
   conversations-sidebar width/background, conversation row
   height/radius/font size. Applied via `data-chat-*` hooks in
   composer/message/chat-panel components — every profile and the
   theme editor can set them.
3. `general.startPanel` is theme-managed, so a profile can open on
   its home panel (ChatGPT → Chat, VS Code → Explorer, …).

## Profile layers (`profiles/chatgpt/`)

- layout: sidebar left, hidden regions sidebar+statusbar, titlebar
  full-width main-coloured with toolbar actions + account menu,
  omnibar hidden, secondary panel/sidebar disabled, pinned hidden,
  start panel Chat, flat tabs on main surface, comfortable density,
  16px root font, straight main corners (flush, zero inset/radius).
- color: exact dark/light values above for core/shell/sidebar/tab/
  editor/terminal/chat variables.
- ui-icons: static monochrome, 20px, 1.75 stroke, no animation.
- file-icons: brand pack monochrome. context-menu: default.

## Verification

Headless (`~/workspace/tools/pwtest/chatgpt-profile.mjs`): seed the
profile, sign in with the e2e account, open Chat, measure sidebar
width/background, main background, composer width/radius/background,
column width, root font; screenshot inspected. No `profile ===`
branches in shell/chat code (grep gate).

# ChatGPT profile exact-match

Goal: the ChatGPT profile looks like ChatGPT —
sidebar, composer, colours, typography, spacing — the same exact-match
test as the VS Code profile (`.agents/notes/plans/vscode-profile.md`). Hard rule:
everything through the customisation system, no profile special-case
components or `if (profile === …)` branches. Anything the system cannot
express becomes a general customisation capability usable by all profiles.

## Reference (ChatGPT web, dark / light)

- Main surface `#212121` / `#ffffff`, text `#ececec` / `#0d0d0d`,
  secondary text `#b4b4b4` / `#5d5d5d`.
- Icon rail left of the sidebar (maintainer reference):
  52px rail, 36px buttons, 20px icons, 8px gap, 10px button radius,
  hover/active `#2f2f2f` / `#ececec`, account + settings at the
  bottom; traffic lights in the titlebar.
- Sidebar `#1e1e1e` / `#f9f9f9` as a rounded card (16px radius,
  8px margin) beside the main card, 288px, nav/conversation rows
  36px, 14px text, 10px radius, section labels 12px secondary.
  Main is its own rounded card (16px radius, 8px margin) on the
  panel background.
- Header: minimal, main-surface colour, no status bar, no menubar.
- Message column 768px centred; text 16px / 1.75 line height;
  user bubble `#2f2f2f` / `#f4f4f4`, 24px radius, right aligned,
  assistant plain full column width.
- Composer: 768px centred, stacked layout (text over a controls
  row) at the bottom of the main card, `#2f2f2f` / `#ffffff`,
  24px radius, subtle border + shadow, 16px text,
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
2. Chat theme variables (group `Chat` in `packages/client/src/lib/theme.ts`, defaults
   in `packages/client/src/index.css` reproducing the previous look): column width,
   message font size/line height, user-bubble background/radius/
   padding/max-width, composer background/border/radius/shadow,
   conversations-sidebar width/background, conversation row
   height/radius/font size. Applied via `data-chat-*` hooks in
   composer/message/chat-panel components — every profile and the
   theme editor can set them.
3. `general.startPanel` is theme-managed, so a profile can open on
   its home panel (ChatGPT → Chat, VS Code → Explorer, …).
4. Activity-bar button surface vars (`--activitybar-button-radius`,
   `--activitybar-hover-background`, `--activitybar-active-background`;
   defaults 0/transparent reproduce the VS Code square-edge look), so
   a rail can have rounded filled buttons like ChatGPT/Codex.
5. Chat card vars (`--chat-panel-background`, `--chat-sidebar-radius`,
   `--chat-sidebar-margin`, `--chat-main-background`,
   `--chat-main-radius`, `--chat-main-margin`; defaults flush/transparent
   reproduce the previous look) via `data-chat-panel`/`data-chat-main`
   hooks, so conversations sidebar and main render as separate
   rounded cards with a gap.

## Profile layers (`.data/resourcepacks/chatgpt/`)

- layout: pinned apps as a left activity bar (icon rail), hidden
  regions sidebar+statusbar (the conversations sidebar is the one
  sidebar), titlebar full-width with traffic lights + toolbar
  actions + account menu, omnibar hidden, secondary panel/sidebar
  disabled, start panel Chat, stacked composer, flat tabs on main
  surface, comfortable density, 16px root font, straight main
  corners (flush, zero inset/radius; cards come from chat vars).
- color: exact dark/light values above for core/shell/sidebar/tab/
  editor/terminal/chat variables.
- ui-icons: static monochrome, 20px, 1.75 stroke, no animation.
- file-icons: brand pack monochrome. context-menu: default.

## Verification

Headless (`~/workspace/tools/pwtest/chatgpt-profile.mjs`): seed the
profile, sign in with the e2e account, open Chat, measure rail
width/button radius/active background, sidebar width/background/
radius/margin, main background, composer width/radius/background,
column width, root font; screenshot inspected. No `profile ===`
branches in shell/chat code (grep gate).

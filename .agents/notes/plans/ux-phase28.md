# UX phase 28 — send-key setting for chat composers

Contract for §20 Chat P0 "Composer: … send-key setting" in
`.agents/notes/UX-IMPROVEMENTS.md` (the remainder phase 27 annotated).
Phases 23–27 covered notifications and draft recovery; this phase
closes the composer keyboard contract.

## Problem

Enter always sends in all three composers (Chat, ACP agent, Percy),
Shift+Enter adds a line. Long multi-paragraph prompts — the common
case when briefing an agent — are one stray Enter away from sending
half-written. There is no way to make Enter insert a newline and
send deliberately.

## Contract

- **Setting** `chat.sendKey` in Settings → Chat, select:
  - `enter` (default, stock behaviour): Enter sends, Shift+Enter
    adds a line. Cmd/Ctrl+Enter also sends, as today.
  - `mod-enter`: Enter and Shift+Enter add a line; Cmd/Ctrl+Enter
    sends. The send button always sends in both modes.
- Personal preference, not theme-managed: like the phase 23–25
  notification preferences it stays with the account across profile
  switches (a profile restyles the composer, it does not retrain
  the user's fingers).
- **Pure engine** `src/lib/send-key/` (one function per file):
  `resolveSendKeyMode` junk-tolerant (anything but `mod-enter`
  resolves to stock `enter`), and `decideComposerEnter(mode, key)`
  returning `send | newline | ignore` for a key event shape
  `{ key, shiftKey, ctrlKey, metaKey, altKey, isComposing }`.
  IME composition (`isComposing`, keyCode 229 class) never sends
  in either mode; Alt+Enter never sends.
- **Wiring**: `ChatComposer` (the one wrapper all three views use)
  reads the setting and gates Enter in the capture phase before
  the vendor PromptComposer's own handler: a `newline` decision
  stops propagation and lets the textarea insert the line; a
  `send` decision falls through to the existing submit path, so
  empty/busy/disabled rules stay exactly where they are. Vendor
  code is untouched.
- No new dependencies, i18n keys (settings copy follows the
  existing English schema convention) or profile special cases;
  default reproduces stock behaviour exactly.

## Verification

Unit tests (`tests/unit/send-key.test.ts`): mode resolution junk,
enter mode matrix, mod-enter mode matrix, IME never sends,
Alt+Enter never sends, non-Enter ignored, settings-defaults drift
gate covers the new key.

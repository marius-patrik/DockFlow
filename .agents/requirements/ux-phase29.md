# UX phase 29 — input attributes by field kind <!-- req:ux-phase29-0001 -->

Preserved contract detail (former plan: ux-phase29.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase29-0002 -->

Contract for §18 Forms P0 "Autocomplete/inputmode/autocapitalize <!-- req:ux-phase29-0003 -->
correct per field (email, URL, code, search); paste never blocked"
in `.agents/requirements/ux.md`. Phases 23–28 covered notifications,
draft recovery and the composer send key; this phase fixes the
keyboard/autofill contract of every shared text field at once.

## Problem <!-- req:ux-phase29-0004 -->

The shared `Input` (`packages/client/src/components/ui/input.tsx`, ~370 call sites) <!-- req:ux-phase29-0005 -->
passes only `type` through. A `type="number"` measurement field gets
whatever keyboard the browser guesses (on iOS, `numeric` has no
minus or decimal point), a URL field autocapitalises and
spell-checks, a search field offers address autofill, and a password
field toggled to `type="text"` for reveal loses its no-capitalise /
no-autocorrect behaviour. Individual call sites that remembered
(auth email) set the attributes by hand; the rest silently don't.

## Contract <!-- req:ux-phase29-0006 -->

- **Pure engine** `packages/client/src/lib/input-attributes/` (one function per <!-- req:ux-phase29-0007 -->
  file): `resolveInputAttributes({ type, name, id })` returns the
  attribute defaults for the field kind —
  `inputMode`, `autoComplete`, `autoCapitalize`, `autoCorrect`,
  `spellCheck`, `enterKeyHint` — and nothing else. It never
  invents a value the caller set: the component spreads defaults
  first, caller props after, so every explicit attribute wins.
- **By type**: `email` → email keyboard, no capitalise/autocorrect, <!-- req:ux-phase29-0008 -->
  no spellcheck; `url` → url keyboard + same text hygiene; `tel` →
  tel keyboard; `search` → search keyboard + `enterKeyHint="search"`
  + autofill off; `number` → `inputMode="decimal"` (minus and <!-- req:ux-phase29-0009 -->
  decimal point reachable, unlike `numeric`) + autofill off; <!-- req:ux-phase29-0010 -->
  `password` → text hygiene only (autocomplete stays the caller's
  current-/new-password choice).
- **By identity hint**: `name`/`id` tokens naming an identity field <!-- req:ux-phase29-0011 -->
  (`email`, `auth-email`, `username`, `full-name`, `phone`,
  `website`, …) earn the matching `autoComplete` token. A field
  that merely mentions email (`invite-email`, someone else's
  address) does not get the user's own address suggested.
- **Code-like text fields**: `name`/`id` tokens such as <!-- req:ux-phase29-0012 -->
  `password`, `token`, `secret`, `otp`, `username`, `hostname`,
  `branch`, `slug` get no capitalise/autocorrect/spellcheck even
  when rendered `type="text"` (password reveal, API keys, host
  names are case-sensitive and never prose).
- Plain text, date/time, checkbox/radio/file/range/color fields <!-- req:ux-phase29-0013 -->
  resolve to no defaults — stock behaviour exactly.
- **Paste is never blocked**: no `onPaste` handler is added <!-- req:ux-phase29-0014 -->
  anywhere; the audit found paste handlers only where paste is a
  feature (files, chat attachments, video URL, GitHub deep links),
  none preventing text paste into a field.
- No new dependencies, i18n keys, settings or profile special <!-- req:ux-phase29-0015 -->
  cases; profiles restyle fields, they do not retrain keyboards.

## Verification <!-- req:ux-phase29-0016 -->

Unit tests (`.dev/tests/unit/input-attributes.test.ts`): per-type <!-- req:ux-phase29-0017 -->
defaults, identity-hint autocomplete allowlist vs mention-only
fields, code-like text hygiene incl. password-as-text, plain and
non-text types resolve empty, junk input resolves empty.

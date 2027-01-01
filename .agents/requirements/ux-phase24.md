# UX phase 24 — opt-in sound design <!-- req:ux-phase24-0001 -->

Preserved contract detail (former plan: ux-phase24.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase24-0002 -->

Contract for the §14 P1 box in `.agents/requirements/ux.md`: "Sound <!-- req:ux-phase24-0003 -->
design (opt-in, off by default): subtle success/error/message cues
with volume + per-event toggles." It stacks on `agent/ux-phase23`
(merging it lands phases 19–24). Phases 1–23 covered launchpad,
palette/states, cheat-sheet/offline/toast rules, help centre,
motion, keybinding conflicts, auth form, window title, dangerous
settings, contextual help, UI zoom, launchpad cards, i18n parity,
onboarding profile picker, progressive disclosure, settings
synonyms, coach marks, what's-new deep links, localised
time/numbers, help search, feature-discovery tips, and notification
preferences with quiet hours.

## Problem <!-- req:ux-phase24-0004 -->

Feedback is visual only. A user who steps away during a long import <!-- req:ux-phase24-0005 -->
or export gets no audible signal when it finishes or fails, and
there is no setting to ask for one. Phase 23 gave every toast a
category and one gate; sound hangs off that same gate so a cue can
never announce a notification the user asked to suppress.

## Contract <!-- req:ux-phase24-0006 -->

- **Settings** (General section, `settings.json`; persisted <!-- req:ux-phase24-0007 -->
  localStorage + Postgres per account, defaults reproduce stock
  silence exactly):
  - `general.soundEnabled` — boolean, default `false` (opt-in). <!-- req:ux-phase24-0008 -->
  - `general.soundVolume` — slider 0–100, default 50. Perceived <!-- req:ux-phase24-0009 -->
    gain is quadratic in the slider and capped low (max 0.15), so
    even 100 is a cue, never an alarm.
  - `general.soundSuccess` / `general.soundMessage` / <!-- req:ux-phase24-0010 -->
    `general.soundWarning` / `general.soundError` — per-event
    booleans, default `true` (they only matter once sound is on).
    Toast categories map: success → success, info/untyped →
    message, warning → warning, error → error. `loading` never
    sounds; its success/error resolution does.
  - Not theme-managed: sound is a personal preference, not part of <!-- req:ux-phase24-0011 -->
    a profile's look, so it stays with the account across profile
    switches (same reasoning as phase 23).
- **Pure engine** `packages/client/src/lib/sound-cues/` (one function per file): <!-- req:ux-phase24-0012 -->
  - `sound-preferences.ts` — types + stock defaults (off, 50, <!-- req:ux-phase24-0013 -->
    every event on, no quiet window).
  - `resolve-sound-preferences(values)` — settings record → typed <!-- req:ux-phase24-0014 -->
    preferences, junk → stock; also carries the phase-23 quiet
    window so sound honours it.
  - `cue-for-category(category)` — the note sequence per event: <!-- req:ux-phase24-0015 -->
    success two ascending notes, message one soft note, warning
    one mid note, error two descending low notes. Short
    (≤ 320 ms), sine only.
  - `should-play-sound-cue(type, preferences, date, lastPlayedAt)` <!-- req:ux-phase24-0016 -->
    — the one decision: master off, event off, volume 0, loading,
    inside quiet hours (all categories — a warning may break
    through visually, it does not make noise at 3am), or a cue
    played < 150 ms ago (burst coalescing; error overrides the
    coalesce window so a failure is never swallowed by a success
    chirp) all stay silent.
  - `sound-gate.ts` — live registry fed by `applySettings`, the <!-- req:ux-phase24-0017 -->
    single settings entry point; the toast manager calls
    `playSoundCue(type)` only for toasts that pass the phase-23
    gate (allowed `add`, suppressed→allowed `update`, or a live
    toast changing type). No import cycle.
  - `play-sound-cue.ts` — WebAudio renderer: one lazily created <!-- req:ux-phase24-0018 -->
    `AudioContext`, oscillator + gain envelope per note, resumes
    a suspended context best-effort and fails silent. No audio
    assets, no new dependencies.
- **Copy**: settings labels/descriptions in `settings.json`; <!-- req:ux-phase24-0019 -->
  what's-new entry. No new i18n keys, no profile special cases,
  no server procedure.

## Verification <!-- req:ux-phase24-0020 -->

Unit tests (`.dev/tests/unit/sound-cues.test.ts`): stock defaults are <!-- req:ux-phase24-0021 -->
silent, junk resolves to stock, volume clamps, category→event
mapping incl. loading silence, per-event toggles, quiet hours
silence every category, burst coalescing with error override,
cue shapes distinct and short, gain curve monotonic and capped.
Settings schema/defaults suites stay green. Biome clean on
touched files; toast/settings bun-build syntax ok. Headless
screenshot cannot evidence sound; check after merge + hard-reload:
Settings → General, turn Sound cues on, save a document (soft
ascending cue), trigger an error toast (descending cue), set
volume 0 (silence), enable quiet hours covering now (visual
warning, no sound).

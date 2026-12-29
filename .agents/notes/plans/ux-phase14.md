# UX phase 14 — profile picker during onboarding

Contract for the §1 P1 box in `.agents/notes/requirements/ux.md`: "Profile
picker during onboarding with live preview
(Dockflow/VS Code/Claude/ChatGPT/macOS/Windows) — accept: preview
renders real shell, choice applies instantly, changeable later."

## Problem

Profiles are the headline customisation feature, but a first-time
user only finds them buried in Settings → Profiles. The welcome
surface (phase 12 launchpad, first-run state) offers files/chat/
document and the setup checklist, yet never shows that Dockflow can
look exactly like VS Code, macOS, Windows 11, Claude or ChatGPT —
the strongest first-run demonstration of the customisation system.

## Contract

- **Welcome state only**: the picker renders in `EmptyWorkspace`
  when the user is not returning (no recent files/conversations),
  above the setup checklist. Returning users keep the launchpad
  unchanged; the picker never blocks or nags.
- **Live preview is the real shell**: choosing a card activates the
  profile through the same `profileActivationPatch` +
  `updateSettingsValues` path as Settings → Profiles, so the whole
  shell restyles instantly around the picker (per-profile settings
  snapshots included). No mock preview, no profile special cases —
  cards are manifest data (`label`/`description`) over one shared
  component. Activation does not change `userProfiles`, so no
  profile-folder sync is needed.
- **Pure ordering logic** in `packages/client/src/lib/profile-picker/`
  (one function per file): `buildProfilePicker` orders the six
  built-ins canonically (Dockflow, VS Code, Claude, ChatGPT, macOS,
  Windows), then user profiles in their stored order, dedupes by
  id, drops blank labels, and marks the active profile.
- **Accessible**: toggle cards with `aria-pressed`,
  visible active state (border + "Active" label, never colour
  alone), focus-visible ring, semantic theme tokens so every
  profile restyles the picker as data.
- Copy is i18n `launchpad.profile*` EN/CS/SK (parity-enforced,
  phase 13). Manifest labels/descriptions are profile data.
- Changeable later: hint text points at Settings → Profiles.
  What's-new entry names the surface. No new dependencies.

## Verification

- Unit tests `.dev/tests/unit/profile-picker.test.ts`: canonical order,
  user profiles after built-ins, dedupe/blank drop, active marking,
  no active profile.
- i18n parity test stays green with the new keys in all locales.
- Biome clean on touched files; bun build syntax check.
- Headless screenshot pending (same caveat as phases 3–13); the §1
  box is flipped with that caveat noted.

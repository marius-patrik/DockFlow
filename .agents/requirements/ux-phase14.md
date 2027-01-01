# UX phase 14 — profile picker during onboarding <!-- req:ux-phase14-0001 -->

Preserved contract detail (former plan: ux-phase14.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:ux-phase14-0002 -->

Contract for the §1 P1 box in `.agents/requirements/ux.md`: "Profile <!-- req:ux-phase14-0003 -->
picker during onboarding with live preview
(Dockflow/VS Code/Claude/ChatGPT/macOS/Windows) — accept: preview
renders real shell, choice applies instantly, changeable later."

## Problem <!-- req:ux-phase14-0004 -->

Profiles are the headline customisation feature, but a first-time <!-- req:ux-phase14-0005 -->
user only finds them buried in Settings → Profiles. The welcome
surface (phase 12 launchpad, first-run state) offers files/chat/
document and the setup checklist, yet never shows that Dockflow can
look exactly like VS Code, macOS, Windows 11, Claude or ChatGPT —
the strongest first-run demonstration of the customisation system.

## Contract <!-- req:ux-phase14-0006 -->

- **Welcome state only**: the picker renders in `EmptyWorkspace` <!-- req:ux-phase14-0007 -->
  when the user is not returning (no recent files/conversations),
  above the setup checklist. Returning users keep the launchpad
  unchanged; the picker never blocks or nags.
- **Live preview is the real shell**: choosing a card activates the <!-- req:ux-phase14-0008 -->
  profile through the same `profileActivationPatch` +
  `updateSettingsValues` path as Settings → Profiles, so the whole
  shell restyles instantly around the picker (per-profile settings
  snapshots included). No mock preview, no profile special cases —
  cards are manifest data (`label`/`description`) over one shared
  component. Activation does not change `userProfiles`, so no
  profile-folder sync is needed.
- **Pure ordering logic** in `packages/client/src/lib/profile-picker/` <!-- req:ux-phase14-0009 -->
  (one function per file): `buildProfilePicker` orders the six
  built-ins canonically (Dockflow, VS Code, Claude, ChatGPT, macOS,
  Windows), then user profiles in their stored order, dedupes by
  id, drops blank labels, and marks the active profile.
- **Accessible**: toggle cards with `aria-pressed`, <!-- req:ux-phase14-0010 -->
  visible active state (border + "Active" label, never colour
  alone), focus-visible ring, semantic theme tokens so every
  profile restyles the picker as data.
- Copy is i18n `launchpad.profile*` EN/CS/SK (parity-enforced, <!-- req:ux-phase14-0011 -->
  phase 13). Manifest labels/descriptions are profile data.
- Changeable later: hint text points at Settings → Profiles. <!-- req:ux-phase14-0012 -->
  What's-new entry names the surface. No new dependencies.

## Verification <!-- req:ux-phase14-0013 -->

- Unit tests `.dev/tests/unit/profile-picker.test.ts`: canonical order, <!-- req:ux-phase14-0014 -->
  user profiles after built-ins, dedupe/blank drop, active marking,
  no active profile.
- i18n parity test stays green with the new keys in all locales. <!-- req:ux-phase14-0015 -->
- Biome clean on touched files; bun build syntax check. <!-- req:ux-phase14-0016 -->
- Headless screenshot pending (same caveat as phases 3–13); the §1 <!-- req:ux-phase14-0017 -->
  box is flipped with that caveat noted.

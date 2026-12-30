# museic free-team signing renewal

Status: PLAN row 58 (TODO P2), Issue #253. Separate track: museic,
unrelated to Dockflow; the app checkout is `~/workspace/projects/museic`
on the Mac. This plan is the renewal contract for the installed iOS
build; it stays while PLAN row 58 stays.

## Current state (verified 2026-12-29)

- Installed: museic v0.1.0 on iPhone 15 Pro.
- Provisioning profile expires **2027-01-03 18:01 CET**. After expiry
  the installed build stops launching until a renewed build installs.
- Mac checkout clean at `7509948`; unsigned `iphoneos` build succeeds;
  iPhone paired and connected; a valid Apple Development identity is
  present.
- A signed build over SSH fails at CodeSign with
  `errSecInternalComponent`: the login keychain is GUI-only, so the
  signing step runs in the Mac GUI session. An unsigned build or an
  SSH attempt is not a renewal and is never reported as one.

## Renewal run (maintainer, Mac GUI session, before 2027-01-03 18:01 CET)

1. Open Terminal in the Mac GUI session (not SSH).
2. Run `~/museic-renew.sh`. The script performs the signed build,
   `codesign` verification and `devicectl` install, and prints the
   new provisioning-profile expiry.
3. Launch museic on the iPhone and confirm playback starts.

## Done evidence (all four, recorded in PLAN row 58)

- Signed build succeeds in the GUI session.
- `codesign` verification passes on the installed bundle.
- `devicectl` install to the iPhone succeeds and the app launches.
- The new profile expiry printed by the script replaces the old date
  in PLAN row 58 in the same change that reports the renewal.

## Cadence

Free-team provisioning is short-lived, so renewal repeats before each
printed expiry: run the same GUI-session script, record the new
expiry in PLAN row 58, and keep the row open while the free-team
route is the installed route. The row closes when a longer-lived
signing route replaces it or museic stops being installed this way.

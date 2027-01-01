# Music library residency depth — client-device sources (slice 44) <!-- req:music-residency-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-residency-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Library residency (measured 8/
 at conversion). It extends the locations model in
[music-residency.md](music-residency.md), it does not supersede it.
No new dependencies, no schema change. Pure logic in
`packages/client/src/lib/music-residency-depth.ts`; procedures in
`packages/server/src/music-residency-depth.ts` (auto-MCP); panel
surface in the Residency view.

## Contract <!-- req:music-residency-depth-0003 -->

- **Client-device folder source (File System Access)**: the panel <!-- req:music-residency-depth-0004 -->
  picks a folder with `showDirectoryPicker`, persists the directory
  handle in IndexedDB (`dockflow-music` / `client-folders`) with its
  manifest, and re-grants permission with one click when the browser
  drops it (`queryPermission` / `requestPermission`). Rescan walks
  the folder recursively (adjustable max files / max depth /
  auto-rescan-on-open / mark-missing prefs, persisted locally),
  builds the relative manifest and syncs it. Absolute paths never
  leave the device; the server sees `sourceName/relative/path` only.
- **Firefox/Safari fallback**: where the picker is absent, a <!-- req:music-residency-depth-0005 -->
  `webkitdirectory` input imports the folder manifest the same way
  (no handle persistence, so no rescan), and the picked files can
  instead be uploaded to the server library through the existing
  host-gated upload. Capability detection is a pure descriptor
  (`clientSourceCapability`) so the UI states exactly what this
  browser can do.
- **Manifest sync (server)**: `music.clientSourceSync` diffs the <!-- req:music-residency-depth-0006 -->
  previous manifest against the current one, registers added audio
  files as client-resident tracks (title/artist/album/track number
  parsed from the relative path), updates sizes of changed files,
  and marks removed files missing instead of deleting them (never
  lose data). Client state persists in `external_refs` as a
  `dockflow-client-state` entry (device id/name, source name,
  present/missing, last seen); `locationsForTrack` honours it, so
  the resolver's same-device and missing rules apply to primary
  client rows. Reappearing files clear the missing mark.
- **Client-device playback**: a client track whose folder handle is <!-- req:music-residency-depth-0007 -->
  granted plays straight from the device file (object URL through
  the same audio graph); no bytes go to the server.
- **Per-device source registry**: `music.deviceSources` derives the <!-- req:music-residency-depth-0008 -->
  registry (device, source name, track count, missing count, last
  seen) from client locations across the library; the panel lists
  this device's saved folders with permission state, last scan,
  track count, rescan / re-grant / remove.
- **Recovery actions**: unavailable copies get named one-click <!-- req:music-residency-depth-0009 -->
  recovery actions (`recoveryActionsFor`): re-grant permission,
  rescan folder, pick folder again, play another copy, remove copy.
- **Copy/move + delete-copy plans**: `copyMovePlan` and <!-- req:music-residency-depth-0010 -->
  `deleteCopyPlan` validate a client ⇄ server copy/move or a copy
  deletion (quota, device-online, hash-verify steps, only-copy
  confirmation gate) and return the ordered steps.

## Honest limits <!-- req:music-residency-depth-0011 -->

Copy/move and delete-copy are validated plans with ordered steps and <!-- req:music-residency-depth-0012 -->
an only-copy confirmation gate; the plan contract does not claim an
execution transport behind it. Folder handles and absolute paths
never leave the device. The audio element lives in the panel.

## Preserved contract detail (former plan: music-residency-depth.md; disposition: preserved) <!-- req:music-residency-depth-0013 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-residency-depth-0014 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Library residency parity section depth on top of <!-- req:music-residency-depth-0015 -->
slice 34 (`.agents/requirements/music-residency.md`). No new dependencies, no
schema change. Pure logic in `packages/client/src/lib/music-residency-depth.ts`;
procedures in `packages/server/src/music-residency-depth.ts` (auto-MCP);
panel surface in the existing Residency view.

  `deleteCopyPlan` validate a client ⇄ server copy/move or a <!-- req:music-residency-depth-0016 -->
  copy deletion (quota, device-online, hash-verify steps,
  only-copy confirmation gate) and return the ordered steps.
  Execution transport (chunked upload of the chosen file, queued
  server → client writes) stays open and is stated as such.

Out of scope, stated plainly: Tauri native folder source (no Rust <!-- req:music-residency-depth-0017 -->
on the VM), owner-device relay transport, transient transcode of
exotic client codecs, tag write-back through a client handle, and
shell-level playback (the audio element still lives in the panel;
that is shell work, not music files). Their boxes stay open.

Unit tests over capability detection, path parsing, manifest sync <!-- req:music-residency-depth-0018 -->
planning, prefs/source normalisation, recovery actions, copy/delete
plans and the device registry; smoke checks procedure presence;
i18n parity EN/CS/SK; scoped typecheck of touched files.

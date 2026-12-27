# Image slice 29 — Colour Management & ICC Verification (§44)

Contract for parity §44. No new dependencies, no profile special cases.
Compound boxes stay unchecked until every clause verifies. All file
processing is server-side; the client renders reports and sends
parameters. Pure rules live in `src/lib/image-colour/` so the panel,
server probes and unit tests share one implementation. This slice
closes the stated partials: binary ICC profiles ("matrix profiles
only; binary ICC pending", access-formats), assign-vs-convert on
open (§41), proof presets (§41) and PNG ICC chunk editing.

## Shape

- `src/lib/image-colour/` — pure catalogue + ICC engine:
  - Catalogue as data (12 cases across profiles, containers,
    policy, proofing), each with group, detail, honest status
    (`handled` / `partial`) and backing procedure. Diacritics-folded
    search.
  - Working spaces as data: sRGB, Adobe RGB (1998), ProPhoto RGB,
    Display P3 — primaries, white point, gamma/TRC, derived XYZ
    matrix (Bradford-adapted to D50 PCS).
  - Binary ICC v2 matrix profile builder: 128-byte header, tag
    table, `desc`, `wtpt`, `rXYZ/gXYZ/bXYZ`, `rTRC/gTRC/bTRC`
    (curveType gamma), `cprt`; tolerant parser (header fields,
    tag directory, XYZ/curve/text decoding, junk rejection).
  - Containers: JPEG APP2 `ICC_PROFILE` embed/extract (chunked
    1..n sequencing, other segments byte-identical), PNG `iCCP`
    embed/extract (zlib-deflated profile, CRC32), strip.
  - Colour maths: RGB→XYZ→Lab, ΔE76, gamut test against a target
    space, assign (reinterpret, values unchanged) vs convert
    (matrix + TRC through PCS, values change, appearance kept),
    rendering intents (perceptual/relative/saturation/absolute —
    matrix profiles: relative = Bradford, absolute = unadapted
    white, perceptual/saturation stated matrix approximations),
    black-point compensation flag.
  - Policy: profile-mismatch policy on open (use embedded /
    convert to working / assign working / ask), per-mode
    (RGB/CMYK/gray) policies, remembered exceptions by profile
    name; proof presets (working CMYK, legacy Mac/Windows RGB,
    monitor RGB, sRGB, colour-blindness deuteranopia/protanopia/
    tritanopia simulations as matrices), gamut-warning overlay
    statistics over a pixel buffer.
- `src/server/image-colour.ts` — server engine:
  - `colourReport(doc)` — document working space, embedded-profile
    summary, proof preset list, policy resolution for the doc.
  - `exportWithProfile(doc, format, space)` — real composite
    encoded JPEG or PNG server-side with the binary ICC profile
    embedded; returns base64 + byte size + profile name.
  - `parseProfile(bytes)` — sniff ICC/JPEG/PNG and return the
    parsed profile found inside.
  - `verifyColour()` — deterministic fixture probes per catalogue
    case (profile build/parse round-trip, sRGB red Lab reference,
    assign≠convert, JPEG APP2 chunking, PNG iCCP CRC, gamut
    counts, colour-blindness matrix, policy resolution, …).
- Procedures (auto-MCP): `image.colourCatalogue`,
  `image.verifyColour`, `image.colourProbe`, `image.colourReport`,
  `image.exportWithProfile`, `image.parseProfile` (6 new).
- Panel: `ColourSection` after Metadata — catalogue search,
  working-space picker, proof preset readout, JPEG/PNG export
  download with embedded ICC, verify-all evidence readout.

## Honest scope

- LUT-based (A2B/B2A) ICC profiles, CMYK output profiles and
  true CMYK separation stay status-only: the builder emits matrix
  RGB profiles; the parser reads tag directories of any profile
  and decodes XYZ/curve/text tags, stating LUT tags as present.
- Perceptual/saturation intents on matrix profiles are stated
  approximations (ICC matrix profiles define one intent); the
  catalogue marks them `partial`.
- Display calibration/profiling hardware stays out of scope.

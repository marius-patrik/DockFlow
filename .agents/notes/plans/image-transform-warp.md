# Image slice 32 — Transform & Warp Verification (§47)

Contract for parity §47 in `.agents/notes/parity/photoshop.md`. Follows the
slice 27–31 pattern: catalogue as data, pure engine, server probes,
panel section, auto-MCP procedures. No new dependencies, no profile
special cases. All processing server-side; the panel only renders
server results.

## Scope

- `src/lib/image-transform/catalogue.ts` — 12-case catalogue
  (affine, resampling, perspective, warp presets, puppet pins,
  content-aware scale, repeat transform, reference point) with
  diacritics-folded search + summary, honest status per case.
- `src/lib/image-transform/affine.ts` — pure engine over RGBA
  float buffers (straight alpha):
  - 2×3 affine matrices: compose, invert, apply to points;
    translate/scale/rotate/skew/flip builders about a reference
    point (9-point anchor + custom);
  - inverse-mapping resample with nearest / bilinear / bicubic
    (Catmull-Rom) kernels, edge clamp vs transparent outside;
  - numeric transform readout: W/H %, angle, skew, position —
    decomposition of a composed matrix back to fields;
  - repeat transform (apply again / step-and-repeat with offset
    accumulation and bounds).
- `src/lib/image-transform/warp.ts`:
  - perspective / distort quad mapping (homography from 4 corner
    pairs, solved 8×8), inverse-mapped resample;
  - warp presets (arc, arch, bulge, flag, wave, fish, inflate,
    squeeze, twist, cylinder) as normalised displacement fields
    with bend %;
  - puppet warp: pin drag with inverse-distance falloff over a
    coarse mesh, pinned points stay fixed;
  - content-aware scale seam energy (gradient magnitude) +
    seam carving remove/insert with protected mask.
- `src/server/image-transform.ts` — server engine:
  - `transformReport(doc)` — live document size, layer bounds,
    composite coverage/centroid for transform planning;
  - `transformProbe(id)` — deterministic fixture per case;
  - `verifyTransform()` — all probes, pass/fail evidence;
  - `warpPreview(doc, preset, bend)` — warp the real composite
    server-side, PNG preview + coverage delta.
- Procedures (auto-MCP): `image.transformCatalogue`,
  `image.verifyTransform`, `image.transformProbe`,
  `image.transformReport`, `image.warpPreview` (5 new).
- Panel: `TransformSection` after Layers — catalogue search,
  document transform report, warp preset + bend preview,
  verify-all evidence.

## Honest scope

- Resampling kernels are nearest/bilinear/bicubic; Photoshop's
  Preserve Details / bicubic smoother-sharper variants are
  approximated by bicubic and stated partial.
- Puppet warp is IDW mesh displacement, not ARAP mesh solving;
  stated partial.
- Content-aware scale is seam carving with gradient energy +
  protection mask; Photoshop's exact energy is proprietary.
- Warp presets are normalised displacement fields matching the
  named shapes, not byte-identical Adobe geometry.

# Image slice 38 — Filters verification (§53)

Contract following slices 28–37 verification pattern. New parity §53
with 12 compound cases; boxes stay unchecked until live-client
verification, honest partials noted inline.

## Cases
1. Blur family: Average/Box/Gaussian kernels, Blur More = repeat,
   radius clamping, edge clamp (no wrap bleed).
2. Motion/Radial/Surface/Smart blur approximations: directional
   sampling, spin/zoom sampling, edge-preserving bilateral
   (Surface/Smart threshold), Lens/Shape status partial.
3. Distort: Pinch/Spherize/Twirl/Ripple/ZigZag radial remap,
   Polar Coordinates rect↔polar, Shear curve, Wave generators,
   Displace/Glass/Ocean partial (map-driven).
4. Noise: Add Noise gaussian/uniform, monochromatic, seeded;
   Median; Despeckle/Dust via median radius+threshold; Reduce
   Noise partial.
5. Pixelate: Mosaic cell average, Crystallize seeded Voronoi,
   Pointillize dots, Colour Halftone screen, Facet/Fragment/
   Mezzotint partial.
6. Render: Clouds/Difference Clouds seeded value-noise fBm,
   Fibers streaks, Lens Flare radial falloff; Lighting/Tree/
   Flame/Picture Frame status partial.
7. Sharpen: Sharpen/Edges/More kernels, Unsharp Mask
   amount/radius/threshold, Smart Sharpen partial.
8. Stylize: Emboss, Find Edges (Sobel), Solarize, Diffuse,
   Tiles, Trace Contour, Wind, Extrude/Oil Paint partial.
9. Other: Custom 5×5 convolution scale/offset, High Pass,
   Maximum/Minimum morphology, Offset wrap/repeat/transparent,
   HSB/HSL channel split.
10. Gallery artistic/brush/sketch/texture: catalogue coverage
    against FILTER_CATALOGUE, representative approximations
    (posterize-cutout, grain, halftone pattern), rest partial.
11. Smart Filters + Fade/Last Filter: stack add/reorder/delete,
    per-filter blend mode/opacity mix, mask density/feather mix,
    fade = same mix, repeat-last parameters retained.
12. Live document report + preview: filterable layer inventory,
    mode/depth availability matrix with reasons, preview applies
    chosen filter to real composite server-side.

## Shape
- `src/lib/image-filters/{catalogue,filter-maths}.ts` pure RGBA
  buffer maths, one concern per file, seeded RNG.
- `src/server/image-filters-verify.ts`: report, preview (sharp
  composite), deterministic probes, verify-all.
- Procedures `image.filtersCatalogue/verifyFilters/filtersProbe/
  filtersReport/filtersPreview` (auto-MCP).
- Panel `FiltersVerifySection`, EN/CS/SK i18n.
- Unit tests per case; PLAN/requests/whats-new/parity same change.

Form follows function.

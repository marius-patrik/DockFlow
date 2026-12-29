# Hairline UI components (vendor)

Installed 2026-12-27 from the Hairline UI shadcn registry
(`@hairline` -> https://hairlineui.com/r/{name}.json, configured in
`components.json`) via `bun x shadcn add @hairline/<name> --path packages/client/src/components/hairline`.

- 319 of 343 listed components/blocks installed (499 component/helper files, plus this README).
- 24 Pro blocks could not be installed (registry returns "not found" without
  an All-Access token): terrace-hero, galton-hero, tumbler-hero, groove-hero,
  reed-hero, lumen-hero, mist-hero, veil-hero, rift-hero, ferro-hero,
  halftone-hero, terrain-hero, autoscale-hero, handoff-hero, launch-hero,
  cloudbreak-hero, daylight-hero, aperture-bento, vitals-bento,
  agent-showcase, patch-bay, monolith-cta, press-cta, umbra-footer.
- Free components are MIT licensed (see header in each file).
- Keyframes used by these components were added to `packages/client/src/index.css` by the CLI.
- Vendor code: Biome lint/format/assist disabled for this directory.
  One minimal type fix was applied in `action-receipt.tsx`
  (`label[shown as keyof typeof label]`); re-apply if reinstalling.

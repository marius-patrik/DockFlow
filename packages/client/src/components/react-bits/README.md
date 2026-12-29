# React Bits components (vendor)

Installed 2026-12-27 from the React Bits shadcn registry
(`@react-bits` -> https://reactbits.dev/r/{name}.json, configured in
`components.json`) via `bun x shadcn add @react-bits/<Name-TS-TW> --path packages/client/src/components/react-bits`.

- All 242 components installed, TypeScript + Tailwind variant only
  (JS/CSS variants not installed), one file per component, plus
  this README.
- npm dependencies added by the CLI: gsap, @gsap/react, ogl, three,
  @types/three, @react-three/fiber, @react-three/drei, matter-js,
  @types/matter-js, @use-gesture/react, @hugeicons/react,
  @hugeicons/core-free-icons, vgpu, mermaid.
- Vendor code: Biome lint/format/assist disabled for this directory.
  One minimal type fix was applied in `PixelSwap.tsx`
  (`timer: ReturnType<typeof setTimeout>`); re-apply if reinstalling.

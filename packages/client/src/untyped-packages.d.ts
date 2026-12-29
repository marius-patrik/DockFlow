/**
 * Ambient declarations for packages that ship no TypeScript types.
 * The shapes are narrowed at each import site (ClipperLike /
 * ClipperModule / ZoneClipper / WispServerModule); these declarations
 * only give the imports a typed boundary instead of suppressions.
 */
declare module 'clipper2-wasm/dist/es/clipper2z.js' {
  const createClipper: () => Promise<unknown>;
  export default createClipper;
}

declare module '@mercuryworkshop/wisp-js/server' {
  export const server: unknown;
}

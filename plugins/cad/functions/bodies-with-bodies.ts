import type { CadBody, CadDesign } from '../cad-types';

export const withBodies = (design: CadDesign, bodies: CadBody[]): CadDesign => ({
  ...design,
  bodies,
});

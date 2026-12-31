export const escFilterPath = (p: string) =>
  p.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");

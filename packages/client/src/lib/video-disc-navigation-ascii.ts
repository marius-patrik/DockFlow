export const ascii = (b: Uint8Array, o: number, len: number) =>
  String.fromCharCode(...b.slice(o, o + len)).replace(/\0.*$/, '');

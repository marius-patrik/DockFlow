export const u16le = (b: Uint8Array, o: number) => b[o]! | (b[o + 1]! << 8);

import type { KeepOptions } from './model';

export const defaultKeepOptions = (): KeepOptions => ({
  keepWithNext: 0,
  keepLinesTogether: false,
  widowControl: 2,
  orphanControl: 2,
});

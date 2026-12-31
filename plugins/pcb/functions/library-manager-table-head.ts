import type { LibraryKind } from './library-manager';

export const tableHead = (kind: LibraryKind) =>
  kind === 'symbol' ? 'sym_lib_table' : 'fp_lib_table';

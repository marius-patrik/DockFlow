export const MAX_ROWS = 1_048_576;

export const MAX_COLUMNS = 16_384;

export const REF_PATTERN =
  /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))?!?(?:(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?|(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})|(\$?)(\d+):(\$?)(\d+))/;

export interface AxisEdit {
  axis: 'row' | 'column';
  kind: 'insert' | 'delete';
  /** Zero-based first inserted/deleted row or column. */
  at: number;
  count: number;
  /** Band on the other axis for insert/delete-cells; undefined = all. */
  bandStart?: number | undefined;
  bandEnd?: number | undefined;
}

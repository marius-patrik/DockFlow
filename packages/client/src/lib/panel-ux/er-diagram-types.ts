/**
 * ER diagram model for the Database panel (§20 Database): parse the
 * foreign-key references drivers report (`schema.table(column)`,
 * `table(column)`), build edges between known tables, and lay tables
 * out in dependency layers (referenced tables left of the tables that
 * reference them; cycles fall back to alphabetical layers).
 */
export interface ErColumn {
  name: string;
  type: string;
  primaryKey: boolean;
  foreignKey: string | null;
}

export interface ErTable {
  name: string;
  columns: ErColumn[];
}

export interface ErEdge {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
}

export interface ErNode extends ErTable {
  x: number;
  y: number;
  width: number;
  height: number;
}

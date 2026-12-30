/* Sheet data-model engine (PLAN 86): the model behind Data Tools'
 * Relationships / Manage Data Model / measures surface. Pure model —
 * tables, many-to-one relationships, measures and calculated columns,
 * with named validation errors and filter-propagation paths. DAX is
 * checked for reference integrity and evaluated by `evaluateDax`
 * below; calculated columns are materialised row-by-row by
 * `materializeCalculatedColumns`; CUBE calls are parsed by
 * `parseCubeCall`. */

export interface DataModelTable {
  name: string;
  columns: string[];
}

export type CrossFilterDirection = 'single' | 'both';

export interface DataModelRelationship {
  /** Many side of the relationship. */
  fromTable: string;
  fromColumn: string;
  /** One (lookup) side of the relationship. */
  toTable: string;
  toColumn: string;
  active: boolean;
  crossFilter: CrossFilterDirection;
}

export interface DataModelMeasure {
  name: string;
  table: string;
  expression: string;
}

export interface DataModelCalculatedColumn {
  table: string;
  name: string;
  expression: string;
}

export interface DataModel {
  tables: DataModelTable[];
  relationships: DataModelRelationship[];
  measures: DataModelMeasure[];
  calculatedColumns: DataModelCalculatedColumn[];
}

export const EMPTY_DATA_MODEL: DataModel = {
  tables: [],
  relationships: [],
  measures: [],
  calculatedColumns: [],
};

export interface DataModelValidation {
  errors: string[];
  warnings: string[];
}

/* ------------------------------------------------------------------ */

export type DaxValue = number | string | boolean | null;

/** Table name -> rows; row keys are column names. */
export type DataModelData = Record<string, Array<Record<string, DaxValue>>>;

export interface DaxFilter {
  table: string;
  column: string;
  op: '=' | '<>' | '>' | '>=' | '<' | '<=';
  value: DaxValue;
}

export interface DaxResult {
  value: DaxValue;
  error: string | null;
}

export type DaxNode =
  | { kind: 'literal'; value: DaxValue }
  | { kind: 'measure'; name: string }
  | { kind: 'column'; table: string; column: string }
  | { kind: 'table'; table: string }
  | { kind: 'call'; name: string; args: DaxNode[] }
  | { kind: 'binary'; op: string; left: DaxNode; right: DaxNode }
  | { kind: 'negate'; node: DaxNode };

export class DaxError extends Error {}

export interface DaxContext {
  model: DataModel;
  data: DataModelData;
  filters: DaxFilter[];
  evaluating: Set<string>;
}

export interface CubeCall {
  function: string;
  connection: string;
  /** Member/set expression arguments after the connection, verbatim. */
  arguments: string[];
  caption: string | null;
  error: string | null;
}

export const CUBE_FUNCTIONS: Record<string, { min: number; max: number }> = {
  CUBEMEMBER: { min: 2, max: 3 },
  CUBEMEMBERPROPERTY: { min: 3, max: 3 },
  CUBEKPIMEMBER: { min: 3, max: 4 },
  CUBERANKEDMEMBER: { min: 3, max: 4 },
  CUBESET: { min: 2, max: 5 },
  CUBESETCOUNT: { min: 1, max: 1 },
  CUBEVALUE: { min: 1, max: 255 },
};

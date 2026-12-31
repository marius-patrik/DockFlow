/* Sheet CUBE execution (PLAN row 54, Data Tools): evaluates the
 * Excel CUBE* functions against the in-memory data model, the
 * execution half left open after `parseCubeCall` landed in
 * sheet-data-model.ts. Kept in its own module so it composes with
 * the calculated-column materialisation there without either side
 * rewriting the other.
 *
 * Member expressions follow the MDX-ish spelling Excel writes for a
 * data-model connection:
 *   [Measures].[Total Sales]        a measure
 *   [Total Sales]                   bare measure shorthand
 *   [Region].[Name].&[North]        dimension member by key
 *   [Region].[Name].[North]         dimension member by caption
 * Sets are explicit `{member, member}` lists or
 * `[Table].[Column].Children` / `.Members` (distinct values present
 * in the data) and `[Measures].Children` / `.Members`.
 *
 * Everything outside that subset — unknown tables, columns,
 * measures, members, KPI properties the model does not carry,
 * malformed ranks/sort orders — is a named error, never a guessed
 * value. OLAP/MDX execution against an external cube remains open;
 * this executes against the workbook data model only. */

import { evaluateDax } from './evaluate-dax';
import { parseCubeCall } from './parse-cube-call';
import type { DataModel, DataModelData, DaxFilter, DaxValue } from './sheet-data-model';

export interface CubeMember {
  kind: 'measure' | 'dimension';
  /** Measure name, or the dimension member's caption. */
  caption: string;
  /** Canonical member expression, e.g. `[Region].[Name].&[North]`. */
  expression: string;
  table: string | null;
  column: string | null;
  /** Typed data value for a dimension member; null for a measure. */
  value: DaxValue;
}

export interface CubeResult {
  /** Scalar for member/value/property/count calls; member captions
   * for CUBESET. Null whenever `error` is set. */
  value: DaxValue | string[] | null;
  members: CubeMember[];
  caption: string | null;
  error: string | null;
}

export interface CubeOptions {
  /** When set, the call's connection argument must match it
   * (case-insensitive); otherwise any non-empty connection name is
   * accepted as already routed to this model by the caller. */
  connection?: string;
}

class CubeError extends Error {}

function fail(error: string): CubeResult {
  return { value: null, members: [], caption: null, error };
}

function ok(
  value: DaxValue | string[],
  members: CubeMember[] = [],
  caption: string | null = null,
): CubeResult {
  return { value, members, caption, error: null };
}

/** Split a call's argument list on top-level commas, respecting
 * strings, brackets and nested calls/sets. `parseCubeCall` already
 * validated the function name and argument count; the raw split is
 * repeated here because its caption heuristic cannot represent
 * CUBESET's caption + sort_order + sort_by tail. */
function splitArgs(expression: string): string[] {
  const open = expression.indexOf('(');
  const inner = expression.slice(open + 1, expression.lastIndexOf(')'));
  const args: string[] = [];
  let depth = 0;
  let inString = false;
  let current = '';
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index] as string;
    if (char === '"') {
      if (inString && inner[index + 1] === '"') {
        current += '""';
        index += 1;
        continue;
      }
      inString = !inString;
    } else if (!inString && '([{'.includes(char)) depth += 1;
    else if (!inString && ')]}'.includes(char)) depth -= 1;
    if (char === ',' && !inString && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim() !== '' || args.length > 0) args.push(current.trim());
  return args;
}

function unquote(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2
    ? trimmed.slice(1, -1).replace(/""/g, '"')
    : null;
}

function requireString(value: string, what: string): string {
  const unquoted = unquote(value);
  if (unquoted === null) throw new CubeError(`cube-argument-not-string:${what}`);
  return unquoted;
}

function requireNumber(value: string, what: string): number {
  const parsed = Number(value.trim());
  if (value.trim() === '' || !Number.isFinite(parsed)) {
    throw new CubeError(`cube-argument-not-number:${what}:${value.trim()}`);
  }
  return parsed;
}

/** Bracketed MDX name parts: `[A].[B].&[C]` -> ['A', 'B', '&C'].
 * `]]` inside a part is an escaped `]`, as MDX writes it. Returns
 * null when the text is not exactly dot-joined bracketed parts. */
function memberParts(text: string): string[] | null {
  const parts: string[] = [];
  let index = 0;
  while (index < text.length) {
    let key = false;
    if (text.startsWith('&[', index)) {
      key = true;
      index += 1;
    }
    if (text[index] !== '[') return null;
    let part = '';
    index += 1;
    let closed = false;
    while (index < text.length) {
      if (text[index] === ']') {
        if (text[index + 1] === ']') {
          part += ']';
          index += 2;
        } else {
          closed = true;
          index += 1;
          break;
        }
      } else {
        part += text[index];
        index += 1;
      }
    }
    if (!closed || part.trim() === '') return null;
    parts.push(key ? `&${part.trim()}` : part.trim());
    if (index === text.length) break;
    if (text[index] !== '.') return null;
    index += 1;
    if (index >= text.length) return null;
  }
  return parts.length > 0 ? parts : null;
}

function bracket(name: string): string {
  return `[${name.replace(/]/g, ']]')}]`;
}

function sameValue(left: DaxValue, right: string): boolean {
  if (left === null) return right === '';
  if (typeof left === 'number') return Number(right) === left && right.trim() !== '';
  if (typeof left === 'boolean') return right.toLowerCase() === String(left);
  return left.toLowerCase() === right.toLowerCase();
}

/** Resolve one member expression against the model and its data.
 * A dimension member must exist in the data — Excel returns #N/A
 * for a member the cube does not contain, and guessing a filter
 * value the data never held would silently zero a CUBEVALUE. */
export function resolveCubeMember(text: string, model: DataModel, data: DataModelData): CubeMember {
  const trimmed = text.trim();
  // A nested CUBEMEMBER/CUBERANKEDMEMBER call, as Excel allows a
  // member cell reference to be inlined.
  if (/^CUBE(MEMBER|RANKEDMEMBER)\s*\(/i.test(trimmed)) {
    const nested = evaluateCubeCall(trimmed, model, data);
    if (!nested || nested.error) {
      throw new CubeError(nested?.error ?? `cube-member-unresolved:${trimmed}`);
    }
    const member = nested.members[0];
    if (!member) throw new CubeError(`cube-member-unresolved:${trimmed}`);
    return member;
  }
  const parts = memberParts(requireString(trimmed, 'member'));
  if (!parts) throw new CubeError(`cube-member-malformed:${trimmed}`);

  const measureByName = (name: string): CubeMember | null => {
    const measure = model.measures.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
    return measure
      ? {
          kind: 'measure',
          caption: measure.name,
          expression: `[Measures].${bracket(measure.name)}`,
          table: measure.table,
          column: null,
          value: null,
        }
      : null;
  };

  if (parts.length === 1) {
    const measure = measureByName(parts[0] as string);
    if (measure) return measure;
    throw new CubeError(`cube-measure-unknown:${parts[0]}`);
  }
  if ((parts[0] as string).toLowerCase() === 'measures') {
    if (parts.length !== 2) throw new CubeError(`cube-member-malformed:${trimmed}`);
    const measure = measureByName(parts[1] as string);
    if (measure) return measure;
    throw new CubeError(`cube-measure-unknown:${parts[1]}`);
  }
  if (parts.length !== 3) throw new CubeError(`cube-member-malformed:${trimmed}`);
  const [tableName, columnName, rawValue] = parts as [string, string, string];
  const table = model.tables.find((entry) => entry.name.toLowerCase() === tableName.toLowerCase());
  if (!table) throw new CubeError(`cube-table-unknown:${tableName}`);
  const column = table.columns.find((entry) => entry.toLowerCase() === columnName.toLowerCase());
  if (!column) throw new CubeError(`cube-column-unknown:${table.name}.${columnName}`);
  const wanted = rawValue.startsWith('&') ? rawValue.slice(1) : rawValue;
  const rows = data[table.name] ?? data[tableName] ?? [];
  for (const row of rows) {
    const value = row[column] ?? null;
    if (sameValue(value, wanted)) {
      return {
        kind: 'dimension',
        caption: value === null ? '' : String(value),
        expression: `${bracket(table.name)}.${bracket(column)}.&${bracket(String(value ?? ''))}`,
        table: table.name,
        column,
        value,
      };
    }
  }
  throw new CubeError(`cube-member-unknown:${table.name}.${column}=${wanted}`);
}

/** Resolve a set expression: an explicit `{...}` list (one kind of
 * member throughout, as Excel requires), `[Table].[Column].Children`
 * / `.Members` for the distinct values in the data, or
 * `[Measures].Children` / `.Members` for every measure. */
export function resolveCubeSet(text: string, model: DataModel, data: DataModelData): CubeMember[] {
  const trimmed = requireString(text, 'set').trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const inner = trimmed.slice(1, -1).trim();
    if (inner === '') return [];
    const members = splitArgs(`(${inner})`).map((entry) =>
      resolveCubeMember(`"${entry.replace(/"/g, '""')}"`, model, data),
    );
    const kinds = new Set(members.map((member) => member.kind));
    if (kinds.size > 1) throw new CubeError('cube-set-mixed-kinds');
    const seen = new Set<string>();
    return members.filter((member) => {
      const key = member.expression.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const children = /^(.+)\.(Children|Members|AllMembers)$/i.exec(trimmed);
  if (children) {
    const parts = memberParts((children[1] as string).trim());
    if (parts?.length === 1 && (parts[0] as string).toLowerCase() === 'measures') {
      return model.measures.map((measure) => ({
        kind: 'measure' as const,
        caption: measure.name,
        expression: `[Measures].${bracket(measure.name)}`,
        table: measure.table,
        column: null,
        value: null,
      }));
    }
    if (parts?.length === 2) {
      const [tableName, columnName] = parts as [string, string];
      const table = model.tables.find(
        (entry) => entry.name.toLowerCase() === tableName.toLowerCase(),
      );
      if (!table) throw new CubeError(`cube-table-unknown:${tableName}`);
      const column = table.columns.find(
        (entry) => entry.toLowerCase() === columnName.toLowerCase(),
      );
      if (!column) throw new CubeError(`cube-column-unknown:${table.name}.${columnName}`);
      const members: CubeMember[] = [];
      const seen = new Set<string>();
      for (const row of data[table.name] ?? data[tableName] ?? []) {
        const value = row[column] ?? null;
        const key = `${typeof value}:${String(value).toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        members.push({
          kind: 'dimension',
          caption: value === null ? '' : String(value),
          expression: `${bracket(table.name)}.${bracket(column)}.&${bracket(String(value ?? ''))}`,
          table: table.name,
          column,
          value,
        });
      }
      return members;
    }
  }
  throw new CubeError(`cube-set-malformed:${trimmed}`);
}

function memberFilter(member: CubeMember): DaxFilter {
  return {
    table: member.table as string,
    column: member.column as string,
    op: '=',
    value: member.value,
  };
}

/** CUBEVALUE core: exactly one measure member, dimension members
 * become the filter context (one per column, as Excel refuses two
 * members of the same hierarchy in one tuple). */
function cubeValue(members: CubeMember[], model: DataModel, data: DataModelData): DaxValue {
  const measures = members.filter((member) => member.kind === 'measure');
  if (measures.length === 0) throw new CubeError('cubevalue-no-measure');
  if (measures.length > 1) {
    throw new CubeError(`cubevalue-multiple-measures:${measures.map((m) => m.caption).join(',')}`);
  }
  const filters: DaxFilter[] = [];
  const filtered = new Set<string>();
  for (const member of members) {
    if (member.kind !== 'dimension') continue;
    const key = `${member.table}.${member.column}`.toLowerCase();
    if (filtered.has(key)) {
      throw new CubeError(`cubevalue-duplicate-dimension:${member.table}.${member.column}`);
    }
    filtered.add(key);
    filters.push(memberFilter(member));
  }
  const measure = measures[0] as CubeMember;
  const result = evaluateDax(bracket(measure.caption), model, data, filters);
  if (result.error) throw new CubeError(result.error);
  return result.value;
}

/** CUBESET sort_order codes: 0 none, 1/2 by sort_by measure
 * ascending/descending, 3/4 alphabetical, 5/6 natural. */
function sortCubeSet(
  members: CubeMember[],
  sortOrder: number,
  sortBy: string | null,
  model: DataModel,
  data: DataModelData,
): CubeMember[] {
  if (sortOrder === 0) return members;
  const natural = (left: string, right: string): number =>
    left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
  const alpha = (left: string, right: string): number =>
    left.toLowerCase() < right.toLowerCase()
      ? -1
      : left.toLowerCase() > right.toLowerCase()
        ? 1
        : 0;
  const sorted = [...members];
  if (sortOrder === 3 || sortOrder === 4) {
    sorted.sort((a, b) => alpha(a.caption, b.caption) * (sortOrder === 3 ? 1 : -1));
  } else if (sortOrder === 5 || sortOrder === 6) {
    sorted.sort((a, b) => natural(a.caption, b.caption) * (sortOrder === 5 ? 1 : -1));
  } else if (sortOrder === 1 || sortOrder === 2) {
    if (!sortBy) throw new CubeError('cubeset-sort-by-required');
    const measure = resolveCubeMember(sortBy, model, data);
    if (measure.kind !== 'measure') {
      throw new CubeError(`cubeset-sort-by-not-measure:${measure.caption}`);
    }
    const scored = sorted.map((member) => ({
      member,
      score:
        member.kind === 'dimension'
          ? cubeValue([measure, member], model, data)
          : cubeValue([member], model, data),
    }));
    scored.sort((a, b) => {
      const left = typeof a.score === 'number' ? a.score : Number.NEGATIVE_INFINITY;
      const right = typeof b.score === 'number' ? b.score : Number.NEGATIVE_INFINITY;
      return (left - right) * (sortOrder === 1 ? 1 : -1);
    });
    return scored.map((entry) => entry.member);
  } else {
    throw new CubeError(`cubeset-sort-order-unknown:${sortOrder}`);
  }
  return sorted;
}

/** Evaluate one CUBE* call against the data model. Returns null
 * for a non-CUBE expression (mirroring `parseCubeCall`); a CUBE
 * call always returns a result, with a named error instead of a
 * guessed value when it cannot be executed. */
export function evaluateCubeCall(
  expression: string,
  model: DataModel,
  data: DataModelData,
  options: CubeOptions = {},
): CubeResult | null {
  const parsed = parseCubeCall(expression);
  if (!parsed) return null;
  try {
    if (parsed.error) throw new CubeError(parsed.error);
    const args = splitArgs(expression.trim());
    if (parsed.function !== 'CUBESETCOUNT') {
      if (parsed.connection.trim() === '') {
        throw new CubeError(`cube-connection-empty:${parsed.function}`);
      }
      if (
        options.connection &&
        parsed.connection.toLowerCase() !== options.connection.toLowerCase()
      ) {
        throw new CubeError(`cube-connection-unknown:${parsed.connection}`);
      }
    }
    const captionArg = (index: number): string | null =>
      args[index] === undefined ? null : requireString(args[index] as string, 'caption');

    switch (parsed.function) {
      case 'CUBEMEMBER': {
        const member = resolveCubeMember(args[1] as string, model, data);
        const caption = captionArg(2) ?? member.caption;
        return ok(caption, [member], caption);
      }
      case 'CUBEVALUE': {
        const members = args.slice(1).map((arg) => resolveCubeMember(arg, model, data));
        return ok(cubeValue(members, model, data), members);
      }
      case 'CUBESET': {
        const caption = captionArg(2);
        const sortOrder = args[3] === undefined ? 0 : requireNumber(args[3], 'sort_order');
        if (!Number.isInteger(sortOrder)) {
          throw new CubeError(`cubeset-sort-order-unknown:${args[3]}`);
        }
        const members = sortCubeSet(
          resolveCubeSet(args[1] as string, model, data),
          sortOrder,
          args[4] ?? null,
          model,
          data,
        );
        return ok(
          members.map((member) => member.caption),
          members,
          caption,
        );
      }
      case 'CUBESETCOUNT': {
        const arg = (args[0] as string).trim();
        const members = /^CUBESET\s*\(/i.test(arg)
          ? (() => {
              const nested = evaluateCubeCall(arg, model, data, options);
              if (!nested || nested.error) {
                throw new CubeError(nested?.error ?? `cubesetcount-not-a-set:${arg}`);
              }
              return nested.members;
            })()
          : resolveCubeSet(arg, model, data);
        return ok(members.length, members);
      }
      case 'CUBERANKEDMEMBER': {
        const members = resolveCubeSet(args[1] as string, model, data);
        const rank = requireNumber(args[2] as string, 'rank');
        if (!Number.isInteger(rank) || rank < 1 || rank > members.length) {
          throw new CubeError(`cuberankedmember-rank-out-of-range:${rank}:${members.length}`);
        }
        const member = members[rank - 1] as CubeMember;
        const caption = captionArg(3) ?? member.caption;
        return ok(caption, [member], caption);
      }
      case 'CUBEMEMBERPROPERTY': {
        const member = resolveCubeMember(args[1] as string, model, data);
        const property = requireString(args[2] as string, 'property');
        if (/^(caption|name)$/i.test(property)) return ok(member.caption, [member]);
        if (member.kind !== 'dimension') {
          throw new CubeError(`cubememberproperty-unknown:${member.caption}.${property}`);
        }
        const table = model.tables.find((entry) => entry.name === member.table);
        const column = table?.columns.find(
          (entry) => entry.toLowerCase() === property.toLowerCase(),
        );
        if (!column) {
          throw new CubeError(`cubememberproperty-unknown:${member.table}.${property}`);
        }
        const row = (data[member.table as string] ?? []).find((entry) =>
          sameValue(entry[member.column as string] ?? null, String(member.value ?? '')),
        );
        return ok(row?.[column] ?? null, [member]);
      }
      case 'CUBEKPIMEMBER': {
        // The model carries measures, not KPIs: property 1 (Value)
        // is the named measure's value; goal/status/trend/weight/
        // current-time-member have no model source and refuse by
        // name rather than fabricating a KPI.
        const name = requireString(args[1] as string, 'kpi_name');
        const property = requireNumber(args[2] as string, 'kpi_property');
        const member = resolveCubeMember(`"[Measures].${bracket(name)}"`, model, data);
        if (property !== 1) {
          throw new CubeError(`cubekpimember-property-unsupported:${name}:${property}`);
        }
        const caption = captionArg(3);
        return ok(cubeValue([member], model, data), [member], caption);
      }
      default:
        throw new CubeError(`unknown-cube-function:${parsed.function}`);
    }
  } catch (error) {
    return fail(error instanceof CubeError ? error.message : `cube-error:${String(error)}`);
  }
}

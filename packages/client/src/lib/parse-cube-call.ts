import { CUBE_FUNCTIONS, type CubeCall } from '@dockflow/plugin-sheet/functions/sheet-data-model';

/** Parse a CUBE* formula call (PLAN 86) into connection + member
 * arguments so the sheet engine can route it at the data model.
 * Returns null for non-CUBE expressions; a malformed CUBE call
 * returns the call with a named error, never a silent null. */
export function parseCubeCall(expression: string): CubeCall | null {
  const match = /^\s*(CUBE[A-Z]+)\s*\((.*)\)\s*$/is.exec(expression);
  if (!match) return null;
  const fn = (match[1] as string).toUpperCase();
  const spec = CUBE_FUNCTIONS[fn];
  if (!spec) {
    return {
      function: fn,
      connection: '',
      arguments: [],
      caption: null,
      error: `unknown-cube-function:${fn}`,
    };
  }
  const inner = match[2] as string;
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
    } else if (!inString && (char === '(' || char === '[')) depth += 1;
    else if (!inString && (char === ')' || char === ']')) depth -= 1;
    if (char === ',' && !inString && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim() !== '' || args.length > 0) args.push(current.trim());
  const unquote = (value: string): string | null =>
    value.startsWith('"') && value.endsWith('"') && value.length >= 2
      ? value.slice(1, -1).replace(/""/g, '"')
      : null;
  if (args.length < spec.min || args.length > spec.max) {
    return {
      function: fn,
      connection: unquote(args[0] ?? '') ?? '',
      arguments: args.slice(1),
      caption: null,
      error: `cube-argument-count:${fn}:${args.length}`,
    };
  }
  const connection = fn === 'CUBESETCOUNT' ? '' : unquote(args[0] ?? '');
  if (connection === null) {
    return {
      function: fn,
      connection: '',
      arguments: args.slice(1),
      caption: null,
      error: `cube-connection-not-string:${fn}`,
    };
  }
  const rest = fn === 'CUBESETCOUNT' ? args : args.slice(1);
  const captionArg =
    (fn === 'CUBEMEMBER' ||
      fn === 'CUBEKPIMEMBER' ||
      fn === 'CUBERANKEDMEMBER' ||
      fn === 'CUBESET') &&
    rest.length > 1
      ? unquote(rest[rest.length - 1] as string)
      : null;
  return {
    function: fn,
    connection,
    arguments: captionArg === null ? rest : rest.slice(0, -1),
    caption: captionArg,
    error: null,
  };
}

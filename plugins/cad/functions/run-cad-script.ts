import type { CadDesign } from '../cad-types';
import { type CadScriptResult, SCRIPT_HELP } from './customisation';

/**
 * Run a script against the design model. The grammar is deliberately
 * a closed command set (no eval, no host access): each line is one
 * `design.<op>(args)` or `print(...)` call with literal arguments.
 */
export function runCadScript(design: CadDesign, script: string): CadScriptResult {
  const next: CadDesign = structuredClone(design);
  const output: string[] = [];
  const errors: string[] = [];
  const operations: string[] = [];
  let counter = next.features.length + 1;
  const lines = script
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  if (lines.length > 500) errors.push('script exceeds 500 lines');
  for (const line of lines.slice(0, 500)) {
    const match = line.match(/^(?:design\.(\w+)|print)\((.*)\)$/);
    if (!match) {
      errors.push(`cannot parse: ${line}`);
      continue;
    }
    const [, op, argText = ''] = match;
    const args = argText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => {
        const quoted = a.match(/^['"](.*)['"]$/);
        return quoted ? quoted[1] : Number(a);
      });
    if (!op) {
      if (argText.includes('features'))
        output.push(next.features.map((f) => `${f.kind}:${f.name}`).join(', ') || '(no features)');
      else if (argText.includes('parameters'))
        output.push(
          (next.parameters ?? []).map((p) => `${p.name}=${p.value}`).join(', ') ||
            '(no parameters)',
        );
      else output.push(String(args[0] ?? ''));
      continue;
    }
    const name = String(args[0] ?? '');
    switch (op) {
      case 'add_box': {
        const [x, y, z] = [Number(args[1]) || 10, Number(args[2]) || 10, Number(args[3]) || 10];
        next.features.push({
          id: `script-box-${counter++}`,
          kind: 'primitive',
          name: name || 'Box',
          shape: 'box',
          size: [x, y, z],
          origin: [0, 0, z / 2],
          operation: 'join',
        } as CadDesign['features'][number]);
        operations.push(line);
        output.push(`added box ${name} ${x}×${y}×${z}`);
        break;
      }
      case 'add_cylinder': {
        const radius = Number(args[1]) || 5;
        const height = Number(args[2]) || 10;
        next.features.push({
          id: `script-cylinder-${counter++}`,
          kind: 'primitive',
          name: name || 'Cylinder',
          shape: 'cylinder',
          size: [radius, height, 0],
          origin: [0, 0, height / 2],
          operation: 'join',
        } as CadDesign['features'][number]);
        operations.push(line);
        output.push(`added cylinder ${name} r${radius} h${height}`);
        break;
      }
      case 'set_parameter': {
        const value = Number(args[1]);
        if (!name || !Number.isFinite(value)) {
          errors.push(`set_parameter needs name and numeric value: ${line}`);
          break;
        }
        next.parameters = [
          ...(next.parameters ?? []).filter((p) => p.name !== name),
          { name, value, unit: 'mm' },
        ] as CadDesign['parameters'];
        operations.push(line);
        output.push(`${name} = ${value}`);
        break;
      }
      case 'suppress':
      case 'unsuppress': {
        const feature = next.features.find((f) => f.name === name);
        if (!feature) {
          errors.push(`unknown feature ${name}`);
          break;
        }
        (feature as { suppressed?: boolean }).suppressed = op === 'suppress';
        operations.push(line);
        output.push(`${op} ${name}`);
        break;
      }
      case 'rename_feature': {
        const feature = next.features.find((f) => f.name === name);
        if (!feature || !args[1]) {
          errors.push(`rename_feature needs an existing feature and a new name: ${line}`);
          break;
        }
        feature.name = String(args[1]);
        operations.push(line);
        output.push(`renamed ${name} → ${String(args[1])}`);
        break;
      }
      case 'help':
        output.push(SCRIPT_HELP);
        break;
      default:
        errors.push(`unknown operation design.${op} (try design.help())`);
    }
  }
  return { design: next, output, errors, operations };
}

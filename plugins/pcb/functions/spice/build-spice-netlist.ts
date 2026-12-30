import { compileNets, placedPins, type Schematic } from '../schematic';
import { analysisDirective } from './analysis-directive';
import { defaultModelFor } from './default-model-for';
import { num } from './num';
import { orderedPins } from './ordered-pins';
import { parseSpiceValue } from './parse-spice-value';
import { powerNetVoltage } from './power-net-voltage';
import { sourceLine } from './source-line';
import { spiceNode } from './spice-node';
import {
  BUILTIN_SPICE_MODELS,
  type NetlistOptions,
  type NetlistResult,
  OPTIONS_PRESETS,
} from './spice-types';
import { validateSpiceText } from './validate-spice-text';

export function buildSpiceNetlist(
  schematic: Schematic,
  options: NetlistOptions = {},
): NetlistResult {
  const warnings: string[] = [];
  const nets = compileNets(schematic).filter((net) => net.pins.length > 0);
  const nodes: Record<string, string> = {};
  const usedNodes = new Set<string>(['0']);
  for (const net of nets) {
    let node = spiceNode(net.name);
    if (node !== '0') {
      let candidate = node;
      let suffix = 2;
      while (usedNodes.has(candidate)) candidate = `${node}_${suffix++}`;
      node = candidate;
      usedNodes.add(node);
    }
    nodes[net.name] = node;
  }
  const nodeForPin = (reference: string, pinNumber: string): string => {
    const net = nets.find((candidate) =>
      candidate.pins.some((pin) => pin.reference === reference && pin.pin === pinNumber),
    );
    return net ? (nodes[net.name] as string) : `NC_${reference}_${pinNumber}`;
  };

  const assignments = new Map((options.models ?? []).map((model) => [model.reference, model]));
  const analysis = options.analysis ?? { kind: 'op' as const };
  const needsAc = ['ac', 'noise', 'disto'].includes(analysis.kind);
  const lines: string[] = [`* ${options.title ?? 'Dockflow simulation'}`];
  const usedModels = new Set<string>();
  const libraryTexts: string[] = [];
  const components: string[] = [];

  for (const symbol of schematic.symbols) {
    if (symbol.reference.startsWith('#')) continue;
    const pins = placedPins(schematic, symbol);
    if (pins.length === 0) {
      warnings.push(`${symbol.reference} (${symbol.libId}) has no symbol definition; skipped`);
      continue;
    }
    const assignment = assignments.get(symbol.reference);
    const order = orderedPins(symbol.reference, pins, assignment?.pinMap);
    const deviceNodes = order.map((index) => {
      const pin = pins[index] as { number: string };
      return nodeForPin(symbol.reference, pin.number);
    });
    const value = assignment?.value ?? symbol.value;
    const letter = symbol.reference.charAt(0).toUpperCase();
    const modelName =
      assignment?.modelName ?? defaultModelFor(symbol.libId, symbol.reference, value);
    if (assignment?.libraryText) {
      const problems = validateSpiceText(assignment.libraryText);
      if (problems.length > 0) warnings.push(...problems);
      else libraryTexts.push(assignment.libraryText.trim());
    }
    const params = assignment?.params
      ? ` ${assignment.params.replace(/[^A-Za-z0-9_=.\s+-]/g, '')}`
      : '';
    components.push(symbol.reference);

    if (letter === 'R' || letter === 'C' || letter === 'L') {
      const parsed = parseSpiceValue(value);
      if (parsed === null)
        warnings.push(
          `${symbol.reference} value "${value}" is not numeric; using 1k/1u/1m default`,
        );
      const fallback = letter === 'R' ? 1000 : letter === 'C' ? 1e-6 : 1e-3;
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${num(parsed ?? fallback)}${params}`,
      );
    } else if (letter === 'V' || letter === 'I') {
      lines.push(
        sourceLine(symbol.reference, deviceNodes.slice(0, 2), value, needsAc && letter === 'V'),
      );
    } else if (letter === 'D') {
      if (modelName) usedModels.add(modelName);
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${modelName ?? 'D1N4148'}${params}`,
      );
    } else if (letter === 'Q') {
      if (modelName) usedModels.add(modelName);
      lines.push(
        `${symbol.reference} ${deviceNodes.slice(0, 3).join(' ')} ${modelName ?? 'Q2N2222'}${params}`,
      );
    } else if (letter === 'M') {
      if (modelName) usedModels.add(modelName);
      const mosNodes =
        deviceNodes.length >= 4
          ? deviceNodes.slice(0, 4)
          : [...deviceNodes.slice(0, 3), deviceNodes[2] ?? '0'];
      lines.push(
        `${symbol.reference} ${mosNodes.join(' ')} ${modelName ?? 'NMOS_2N7000'}${params}`,
      );
    } else if (letter === 'U' || letter === 'X') {
      if (modelName) usedModels.add(modelName);
      const ref = symbol.reference.startsWith('X') ? symbol.reference : `X${symbol.reference}`;
      lines.push(`${ref} ${deviceNodes.join(' ')} ${modelName ?? 'OPAMP_IDEAL'}${params}`);
    } else if (/SW_/i.test(symbol.libId)) {
      usedModels.add('SW_IDEAL');
      lines.push(
        `S${symbol.reference} ${deviceNodes.slice(0, 2).join(' ')} ${deviceNodes[0]} 0 SW_IDEAL`,
      );
    } else {
      warnings.push(
        `${symbol.reference} (${symbol.libId}) has no simulation model; excluded from netlist`,
      );
      components.pop();
    }
  }

  if (options.autoPower !== false) {
    for (const net of nets) {
      const volts = powerNetVoltage(net.name);
      const node = nodes[net.name] as string;
      if (volts === null || node === '0') continue;
      const driven = lines.some((line) => new RegExp(`^V\\S+\\s+${node}\\s`).test(line));
      if (!driven) {
        lines.push(`V_PWR_${node} ${node} 0 DC ${num(volts)}`);
        warnings.push(`Power net ${net.name} auto-driven at ${volts} V (V_PWR_${node})`);
      }
    }
  }
  if (!Object.values(nodes).includes('0')) {
    warnings.push('No ground net (GND) in schematic; ngspice needs node 0');
  }

  for (const name of usedModels) {
    const entry = BUILTIN_SPICE_MODELS.find((model) => model.name === name);
    if (entry) lines.push(entry.definition);
  }
  lines.push(...libraryTexts);

  const preset = OPTIONS_PRESETS[options.optionsPreset ?? 'default'];
  if (preset) lines.push(preset);

  const extraDirectives = [
    ...(options.directives ?? []),
    ...(options.customCommand ? options.customCommand.split('\n') : []),
  ];
  for (const directive of extraDirectives) {
    const trimmed = directive.trim();
    if (!trimmed) continue;
    if (!/^\.(op|dc|ac|tran|noise|tf|pz|disto|options|ic|nodeset|temp|param)\b/i.test(trimmed)) {
      warnings.push(`Ignored unsupported directive: ${trimmed.slice(0, 80)}`);
      continue;
    }
    const problems = validateSpiceText(trimmed);
    if (problems.length > 0) warnings.push(...problems);
    else lines.push(trimmed);
  }

  const probeLines = (options.probes ?? []).map((probe) => {
    if (probe.kind === 'current') return `i(${(probe.reference ?? '').toLowerCase()})`;
    if (probe.kind === 'differential')
      return `v(${spiceNode(probe.net ?? '')},${spiceNode(probe.net2 ?? '')})`;
    return `v(${spiceNode(probe.net ?? '')})`;
  });
  if (probeLines.length > 0) lines.push(`.save ${probeLines.join(' ')}`);

  lines.push(analysisDirective(analysis), '.end');
  return { netlist: `${lines.join('\n')}\n`, warnings, nodes, components };
}

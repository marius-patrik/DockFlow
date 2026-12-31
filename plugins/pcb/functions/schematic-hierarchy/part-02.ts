/** Part 2 of 2 — split from ../schematic-hierarchy.ts; entry re-exports all parts. */
import { compileNets, type Schematic } from '../schematic';
import type { HierarchyIssue } from './part-01';
import { clone, compileProjectNets, flatten } from './part-01';

export function hierarchyIssues(root: Schematic): HierarchyIssue[] {
  const issues: HierarchyIssue[] = [];
  const documents: Array<{ name: string; sheet: Schematic }> = [
    { name: 'Root', sheet: root },
    ...Object.entries(root.subsheets).map(([file, sheet]) => ({ name: file, sheet })),
  ];
  const names = new Map<string, number>();
  for (const { name, sheet } of documents) {
    for (const instance of sheet.sheets) {
      names.set(instance.name, (names.get(instance.name) ?? 0) + 1);
      const sub = sheet.subsheets[instance.file] ?? root.subsheets[instance.file];
      if (!sub) {
        issues.push({
          severity: 'error',
          rule: 'missing_subsheet',
          message: `Sheet ${instance.name} references missing file ${instance.file}`,
          sheet: name,
        });
        continue;
      }
      const labelNames = new Map(
        sub.labels
          .filter((label) => label.kind === 'hierarchical_label')
          .map((label) => [label.text, label]),
      );
      for (const pin of instance.pins) {
        const label = labelNames.get(pin.name);
        if (!label) {
          issues.push({
            severity: 'error',
            rule: 'sheet_pin_without_label',
            message: `Sheet pin ${pin.name} on ${instance.name} has no hierarchical label`,
            sheet: name,
          });
        } else if (label.shape && label.shape !== pin.shape) {
          issues.push({
            severity: 'warning',
            rule: 'sheet_pin_shape_mismatch',
            message: `Sheet pin ${pin.name} shape ${pin.shape} differs from label shape ${label.shape}`,
            sheet: name,
          });
        }
      }
      for (const labelName of labelNames.keys()) {
        if (!instance.pins.some((pin) => pin.name === labelName)) {
          issues.push({
            severity: 'error',
            rule: 'hierarchical_label_without_pin',
            message: `Hierarchical label ${labelName} in ${instance.name} has no sheet pin`,
            sheet: instance.name,
          });
        }
      }
    }
  }
  for (const [sheetName, count] of names) {
    if (count > 1) {
      issues.push({
        severity: 'warning',
        rule: 'duplicate_sheet_name',
        message: `Sheet name ${sheetName} is used ${count} times`,
        sheet: sheetName,
      });
    }
  }
  return issues;
}

export interface IntersheetRef {
  label: string;
  kind: string;
  fromSheet: string;
  fromPage: string;
  /** Pages the label also appears on, e.g. `[2,3]`. */
  reference: string;
  targets: Array<{ sheet: string; page: string; path: string }>;
}

/** Auto-generated intersheet references for global/hierarchical labels. */
export function intersheetRefs(root: Schematic): IntersheetRef[] {
  const flat = flatten(root);
  const occurrences = new Map<
    string,
    Array<{ sheet: string; page: string; path: string; kind: string }>
  >();
  for (const entry of flat) {
    for (const label of entry.sheet.labels) {
      if (label.kind === 'label') continue;
      const list = occurrences.get(label.text) ?? [];
      list.push({ sheet: entry.name, page: entry.page, path: entry.path, kind: label.kind });
      occurrences.set(label.text, list);
    }
    if (entry.instance && entry.parentPath !== null) {
      const parentEntry = flat.find((candidate) => candidate.path === entry.parentPath);
      for (const pin of entry.instance.pins) {
        const list = occurrences.get(pin.name) ?? [];
        list.push({
          sheet: parentEntry?.name ?? 'Root',
          page: parentEntry?.page ?? '1',
          path: entry.parentPath,
          kind: 'sheet_pin',
        });
        occurrences.set(pin.name, list);
      }
    }
  }
  const refs: IntersheetRef[] = [];
  for (const [label, list] of occurrences) {
    for (const occurrence of list) {
      const targets = list.filter((candidate) => candidate.path !== occurrence.path);
      if (!targets.length) continue;
      refs.push({
        label,
        kind: occurrence.kind,
        fromSheet: occurrence.sheet,
        fromPage: occurrence.page,
        reference: `[${[...new Set(targets.map((target) => target.page))].join(',')}]`,
        targets: targets.map(({ sheet, page, path }) => ({ sheet, page, path })),
      });
    }
  }
  return refs.sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Per-instance annotation: reused subsheets get independent references
 * per instance path, first-free numbering, existing assignments kept.
 */
export function annotateInstances(root: Schematic): Schematic {
  const next = clone(root);
  const flat = flatten(next);
  const used = new Set<string>();
  for (const entry of flat) {
    for (const symbol of entry.sheet.symbols) {
      const existing = symbol.instanceRefs?.[entry.path];
      if (existing) used.add(existing);
      else if (entry.path === '/') used.add(symbol.reference);
    }
  }
  for (const entry of flat) {
    if (entry.path === '/') continue;
    for (const symbol of entry.sheet.symbols) {
      if (symbol.reference.startsWith('#')) continue;
      symbol.instanceRefs = symbol.instanceRefs ?? {};
      if (symbol.instanceRefs[entry.path]) continue;
      const prefix = symbol.reference.replace(/\d+$/, '') || 'U';
      let index = 1;
      while (used.has(`${prefix}${index}`)) index++;
      const reference = `${prefix}${index}`;
      symbol.instanceRefs[entry.path] = reference;
      used.add(reference);
    }
  }
  return next;
}

export interface NetHighlightLocation {
  path: string;
  sheet: string;
  wires: string[];
  labels: string[];
  pins: Array<{ reference: string; pin: string }>;
}

/** Every location of a net across the hierarchy (cross-sheet highlight). */
export function netHighlightAcrossSheets(root: Schematic, netName: string): NetHighlightLocation[] {
  const project = compileProjectNets(root).find((net) => net.name === netName);
  if (!project) return [];
  const flat = flatten(root);
  return flat
    .map((entry) => {
      const local = compileNets(entry.sheet).filter(
        (net) =>
          net.name === netName ||
          project.labels.some(
            (label) => label.path === entry.path && net.labels.includes(label.text),
          ),
      );
      const labelTexts = new Set(local.flatMap((net) => net.labels));
      return {
        path: entry.path,
        sheet: entry.name,
        wires: entry.sheet.wires
          .filter(
            (wire) =>
              wire.kind !== 'bus' &&
              entry.sheet.labels.some(
                (label) =>
                  labelTexts.has(label.text) &&
                  wire.points.some(
                    (point) =>
                      Math.abs(point[0] - label.x) < 0.01 && Math.abs(point[1] - label.y) < 0.01,
                  ),
              ),
          )
          .map((wire) => wire.uuid),
        labels: entry.sheet.labels
          .filter((label) => labelTexts.has(label.text))
          .map((label) => label.uuid),
        pins: project.pins
          .filter((pin) => pin.path === entry.path)
          .map(({ reference, pin }) => ({ reference, pin })),
      };
    })
    .filter((location) => location.wires.length || location.labels.length || location.pins.length);
}

import type { Schematic } from '../schematic';
import type { HierarchyIssue } from './hierarchy-types';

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

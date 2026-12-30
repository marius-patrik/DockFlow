import { compileNets, type Schematic } from '../schematic';
import { compileProjectNets } from './compile-project-nets';
import { flatten } from './flatten';
import type { NetHighlightLocation } from './intersheet-ref';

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

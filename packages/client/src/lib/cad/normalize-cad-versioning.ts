import type { CadVersioning } from '../cad-types';

export function normalizeCadVersioning(raw: unknown): CadVersioning {
  const fallback: CadVersioning = { branchName: 'main', referencePins: {} };
  if (!raw || typeof raw !== 'object') return fallback;
  const value = raw as Partial<CadVersioning>;
  const pins: CadVersioning['referencePins'] = {};
  if (value.referencePins && typeof value.referencePins === 'object') {
    for (const [definitionId, pin] of Object.entries(value.referencePins).slice(0, 200)) {
      if (
        pin &&
        Number.isInteger(pin.designId) &&
        pin.designId > 0 &&
        Number.isInteger(pin.version) &&
        pin.version > 0
      ) {
        pins[definitionId.slice(0, 120)] = { designId: pin.designId, version: pin.version };
      }
    }
  }
  const from = value.branchedFrom;
  return {
    branchName:
      typeof value.branchName === 'string' && value.branchName.trim()
        ? value.branchName.trim().slice(0, 80)
        : 'main',
    ...(from &&
    Number.isInteger(from.designId) &&
    from.designId > 0 &&
    Number.isInteger(from.version) &&
    from.version > 0
      ? {
          branchedFrom: {
            designId: from.designId,
            version: from.version,
            branch:
              typeof from.branch === 'string' && from.branch ? from.branch.slice(0, 80) : 'main',
          },
        }
      : {}),
    referencePins: pins,
  };
}

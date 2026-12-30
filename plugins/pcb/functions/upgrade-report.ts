import { detectKicadFile } from './detect-kicad-file';
import { CURRENT_VERSIONS, type UpgradeReport } from './round-trip';

/** KiCad 7/8 (or older) files open and upgrade with a conversion report. */
export function upgradeReport(name: string, text: string): UpgradeReport {
  const info = detectKicadFile(name, text);
  const notes: string[] = [];
  const current = CURRENT_VERSIONS[info.kind];
  const needsUpgrade = current !== undefined && info.version !== null && info.version < current;
  if (needsUpgrade) {
    notes.push(
      `File format ${info.version} (KiCad ${info.kicadMajor ?? '≤8'}) upgrades to ${current} (KiCad 9) on save; geometry, UUIDs and unknown nodes carry over.`,
    );
  }
  if (info.generator && info.generator !== 'dockflow') {
    notes.push(
      `Authored by ${info.generator}${info.generatorVersion ? ` ${info.generatorVersion}` : ''}.`,
    );
  }
  if (info.kind === 'unknown') notes.push('Unrecognised KiCad file kind; content preserved as-is.');
  return { info, needsUpgrade, notes };
}

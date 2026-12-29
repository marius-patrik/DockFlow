/**
 * Profile import validation report (UX §15): what an import
 * contained and what happened to it — layers recognised, files
 * ignored, whether it replaced an existing profile — so import is
 * never a silent success or a silent no-op.
 */
export interface ProfileImportReport {
  ok: boolean;
  summary: string;
  layers: string[];
  ignoredFiles: string[];
  replacedExisting: boolean;
}

const KNOWN_FILE = /(^|\/)(profile\.ya?ml|[^/]+\.(ya?ml|json|theme|itermcolors))$/i;

export function buildProfileImportReport(input: {
  files: Record<string, string>;
  profile: { manifest: { id: string; label: string }; layers: Record<string, unknown> } | null;
  existingIds: readonly string[];
}): ProfileImportReport {
  const names = Object.keys(input.files);
  const ignoredFiles = names.filter((name) => !KNOWN_FILE.test(name));
  if (!input.profile) {
    return {
      ok: false,
      summary:
        names.length === 0
          ? 'Nothing to import: no files were provided.'
          : `No profile found in ${names.length} file${names.length === 1 ? '' : 's'} — expected profile.yaml plus layer YAMLs, or a theme file.`,
      layers: [],
      ignoredFiles,
      replacedExisting: false,
    };
  }
  const layers = Object.entries(input.profile.layers)
    .filter(([, doc]) => doc !== null && doc !== undefined)
    .map(([kind]) => kind)
    .sort();
  const replacedExisting = input.existingIds.includes(input.profile.manifest.id);
  const parts = [
    `${layers.length} layer${layers.length === 1 ? '' : 's'} (${layers.join(', ') || 'none'})`,
    replacedExisting ? 'replaced the existing profile with the same id' : 'added as a new profile',
  ];
  if (ignoredFiles.length > 0) {
    parts.push(
      `ignored ${ignoredFiles.length} unrecognised file${ignoredFiles.length === 1 ? '' : 's'}`,
    );
  }
  return {
    ok: true,
    summary: parts.join('; '),
    layers,
    ignoredFiles,
    replacedExisting,
  };
}

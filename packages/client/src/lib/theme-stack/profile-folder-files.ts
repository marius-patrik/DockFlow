import { stringifyYaml } from '@/lib/stringify-yaml';
import { type ProfileFolder, THEME_LAYER_KINDS } from './part-01';

/** Folder files for export: filename -> YAML text (profile folder shape). */
export function profileFolderFiles(profile: ProfileFolder): Record<string, string> {
  const files: Record<string, string> = {
    'profile.yaml': stringifyYaml(profile.manifest),
  };
  for (const kind of THEME_LAYER_KINDS) {
    const doc = profile.layers[kind];
    if (doc) files[`${kind}.yaml`] = stringifyYaml(doc);
  }
  return files;
}

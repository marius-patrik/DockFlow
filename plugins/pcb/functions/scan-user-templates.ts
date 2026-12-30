import { parseUserTemplate } from './parse-user-template';
import type { ScannedUserTemplate, UserTemplateScan } from './project-home';
import { BUILTIN_TEMPLATES, type ProjectFileText, type ProjectTemplate } from './project-templates';

/**
 * Scan a templates directory listing: each `<dir>/template.json`
 * becomes a user template; `icon.svg` / `meta/info.html` presence and
 * per-directory file counts are reported, malformed manifests and
 * duplicate ids land in `errors` instead of throwing.
 */
export function scanUserTemplates(files: ProjectFileText[]): UserTemplateScan {
  const byDirectory = new Map<string, ProjectFileText[]>();
  for (const file of files) {
    const path = file.path.replace(/\\/g, '/').replace(/^\.\//, '');
    const slash = path.lastIndexOf('/');
    const directory = slash >= 0 ? path.slice(0, slash) : '';
    const list = byDirectory.get(directory) ?? [];
    list.push({ path, text: file.text });
    byDirectory.set(directory, list);
  }
  const templates: ScannedUserTemplate[] = [];
  const errors: UserTemplateScan['errors'] = [];
  const seenIds = new Set(BUILTIN_TEMPLATES.map((template) => template.id));
  const directories = [...byDirectory.keys()].sort();
  for (const directory of directories) {
    const entries = byDirectory.get(directory) ?? [];
    const manifest = entries.find(
      (entry) => entry.path === (directory ? `${directory}/template.json` : 'template.json'),
    );
    if (!manifest) continue;
    let template: ProjectTemplate;
    try {
      template = parseUserTemplate(manifest.text);
    } catch (error) {
      errors.push({
        directory: directory || '.',
        message: error instanceof Error ? error.message : 'Invalid template manifest',
      });
      continue;
    }
    if (seenIds.has(template.id)) {
      errors.push({
        directory: directory || '.',
        message: `Duplicate template id: ${template.id}`,
      });
      continue;
    }
    seenIds.add(template.id);
    const prefix = directory ? `${directory}/` : '';
    templates.push({
      directory: directory || '.',
      template,
      hasIcon: entries.some((entry) => entry.path === `${prefix}icon.svg`),
      hasInfo: files.some((file) => file.path.replace(/\\/g, '/') === `${prefix}meta/info.html`),
      fileCount: files.filter((file) =>
        directory ? file.path.replace(/\\/g, '/').startsWith(prefix) : true,
      ).length,
    });
  }
  return { templates, errors };
}

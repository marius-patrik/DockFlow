import { PROJECT_EXTENSIONS, type ProjectFileText } from './project-lifecycle';
import { basename } from './project-lifecycle-basename';
import { dirname } from './project-lifecycle-dirname';
import { joinPath } from './project-lifecycle-join-path';
import { sanitizeProjectName } from './sanitize-project-name';

/**
 * Save As: copy the project under a new name/location. Project-named
 * files are renamed, library-table URIs that pointed into the old
 * project directory are relinked to `${KIPRJMOD}` form, and the
 * `.kicad_pro` meta filename follows the new name.
 */
export function planSaveAs(
  files: ProjectFileText[],
  oldName: string,
  newNameRaw: string,
  newLocation = '',
): { name: string; directory: string; files: ProjectFileText[]; relinked: string[] } {
  const name = sanitizeProjectName(newNameRaw);
  const oldBase = sanitizeProjectName(oldName);
  const directory = joinPath(newLocation.trim().replace(/\\/g, '/').replace(/\/+$/, ''), name);
  const relinked: string[] = [];
  const out = files.map((file) => {
    const base = basename(file.path);
    const ext = PROJECT_EXTENSIONS.find(
      (candidate) => base.toLowerCase() === `${oldBase.toLowerCase()}${candidate}`,
    );
    const renamed = ext ? `${name}${ext}` : base;
    let text = file.text;
    if (renamed.endsWith('.kicad_pro')) {
      text = text.replace(/"filename":\s*"[^"]*\.kicad_pro"/, `"filename": "${name}.kicad_pro"`);
    }
    if (base === 'sym-lib-table' || base === 'fp-lib-table') {
      const before = text;
      text = text.replace(/\(uri\s+"([^"]+)"\)/g, (whole, uri: string) => {
        // Absolute or old-project-relative URIs become project-relative.
        const marker = `/${oldBase}/`;
        const index = uri.replace(/\\/g, '/').indexOf(marker);
        if (index >= 0) return `(uri "\${KIPRJMOD}/${uri.slice(index + marker.length)}")`;
        if (uri.startsWith(`${oldBase}/`))
          return `(uri "\${KIPRJMOD}/${uri.slice(oldBase.length + 1)}")`;
        return whole;
      });
      if (text !== before) relinked.push(base);
    }
    const subdir = dirname(file.path).split('/').slice(1).join('/');
    return { path: joinPath(joinPath(directory, subdir), renamed), text };
  });
  return { name, directory, files: out, relinked };
}

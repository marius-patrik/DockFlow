import { base, type ProjectFileText, type ProjectTemplate } from './project-templates';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Save a project as a user template: KiCad template directory shape —
 * project files plus `meta/info.html` and `icon.svg`, with a
 * `template.json` manifest Dockflow reads back.
 */
export function saveAsTemplate(
  files: ProjectFileText[],
  meta: { name: string; description: string; category?: string },
): ProjectFileText[] {
  const manifest: ProjectTemplate = {
    id: meta.name
      .trim()
      .toLowerCase()
      .replace(/[^\w]+/g, '-'),
    name: meta.name,
    category: 'General',
    description: meta.description,
    board: { ...base, widthMm: 100, heightMm: 80 },
    variables: { TITLE: '${PROJECT}', REVISION: 'A' },
    readme: `# \${PROJECT}\n\n${meta.description}\n`,
  };
  const info = [
    '<!DOCTYPE html>',
    '<html><head><meta charset="utf-8">',
    `<title>${escapeHtml(meta.name)}</title></head><body>`,
    `<h1>${escapeHtml(meta.name)}</h1>`,
    `<p>${escapeHtml(meta.description)}</p>`,
    '</body></html>',
    '',
  ].join('\n');
  const icon =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
    '<rect x="4" y="4" width="56" height="56" rx="6" fill="#1a7f4b"/>' +
    '<circle cx="20" cy="20" r="5" fill="#f2c14e"/><circle cx="44" cy="44" r="5" fill="#f2c14e"/>' +
    '<path d="M20 20h24v24" stroke="#f2c14e" stroke-width="4" fill="none"/></svg>\n';
  return [
    ...files,
    { path: 'meta/info.html', text: info },
    { path: 'icon.svg', text: icon },
    { path: 'template.json', text: `${JSON.stringify(manifest, null, 2)}\n` },
  ];
}

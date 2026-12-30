import type { VectorDocument } from './model';

const esc = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Variable library XML export (Illustrator-compatible shape, §19). */
export function exportVariablesXml(doc: VectorDocument): string {
  const vars = doc.variables
    .map(
      (v) =>
        `    <variable varName="${esc(v.name)}" trait="http://ns.adobe.com/Variables/1.0/${v.kind}" category="&ns_vars;"/>`,
    )
    .join('\n');
  const sets = doc.dataSets
    .map((set) => {
      const values = doc.variables
        .map((v) => {
          const value = set.values[v.id];
          if (v.kind === 'visibility')
            return `      <v:${esc(v.name)}><v:visibility>${value === true}</v:visibility></v:${esc(v.name)}>`;
          if (v.kind === 'linked-file')
            return `      <v:${esc(v.name)}><v:fileref>${esc(String(value ?? ''))}</v:fileref></v:${esc(v.name)}>`;
          return `      <v:${esc(v.name)}><p>${esc(String(value ?? ''))}</p></v:${esc(v.name)}>`;
        })
        .join('\n');
      return `    <v:sampleDataSet dataSetName="${esc(set.name)}">\n${values}\n    </v:sampleDataSet>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:v="http://ns.adobe.com/Variables/1.0/" xmlns:xlink="http://www.w3.org/1999/xlink">\n  <variableSets xmlns="http://ns.adobe.com/Variables/1.0/">\n    <variableSet locked="none" varSetName="binding1">\n      <variables>\n${vars}\n      </variables>\n      <v:sampleDataSets>\n${sets}\n      </v:sampleDataSets>\n    </variableSet>\n  </variableSets>\n</svg>\n`;
}

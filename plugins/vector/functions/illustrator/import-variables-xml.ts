import { type DataSet, newId, type VariableDef, type VectorDocument } from './model';

const unesc = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/** Variable library XML import; bindings re-attach by variable name. */
export function importVariablesXml(
  doc: VectorDocument,
  xml: string,
): { document: VectorDocument; variables: number; dataSets: number } {
  const variables: VariableDef[] = [];
  const varRe = /<variable\s+varName="([^"]+)"\s+trait="[^"]*\/([a-z-]+)"/g;
  for (let m = varRe.exec(xml); m; m = varRe.exec(xml)) {
    const kind = (
      ['visibility', 'text', 'linked-file', 'graph-data'].includes(m[2] ?? '') ? m[2] : 'text'
    ) as VariableDef['kind'];
    const existing = doc.variables.find((v) => v.name === unesc(m[1] ?? ''));
    variables.push({
      id: existing?.id ?? newId('variable'),
      name: unesc(m[1] ?? ''),
      kind,
      nodeId: existing?.nodeId,
    });
  }
  const dataSets: DataSet[] = [];
  const setRe = /<v:sampleDataSet\s+dataSetName="([^"]+)">([\s\S]*?)<\/v:sampleDataSet>/g;
  for (let m = setRe.exec(xml); m; m = setRe.exec(xml)) {
    const values: DataSet['values'] = {};
    for (const variable of variables) {
      const block = new RegExp(
        `<v:${variable.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>([\\s\\S]*?)</v:${variable.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>`,
      ).exec(m[2] ?? '');
      if (!block) continue;
      const inner = block[1];
      if (inner === undefined) continue;
      if (variable.kind === 'visibility') values[variable.id] = /<v:visibility>true/.test(inner);
      else {
        const fileref = /<v:fileref>([\s\S]*?)<\/v:fileref>/.exec(inner);
        const para = /<p>([\s\S]*?)<\/p>/.exec(inner);
        values[variable.id] = unesc(fileref?.[1] ?? para?.[1] ?? '');
      }
    }
    dataSets.push({ id: newId('dataset'), name: unesc(m[1] ?? ''), values });
  }
  return {
    document: { ...doc, variables, dataSets },
    variables: variables.length,
    dataSets: dataSets.length,
  };
}

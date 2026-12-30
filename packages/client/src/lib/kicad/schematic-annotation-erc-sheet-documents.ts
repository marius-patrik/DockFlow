import type { Schematic } from './schematic';
import type { SheetDocument } from './schematic-annotation-erc';

export function sheetDocuments(root: Schematic): SheetDocument[] {
  const documents: SheetDocument[] = [
    { file: null, name: 'Root', path: '/', index: 0, schematic: root },
  ];
  let index = 1;
  for (const [file, schematic] of Object.entries(root.subsheets)) {
    const instance = root.sheets.find((sheet) => sheet.file === file);
    documents.push({
      file,
      name: instance?.name ?? file,
      path: instance ? `/${instance.uuid}` : `/${file}`,
      index: index++,
      schematic,
    });
  }
  return documents;
}

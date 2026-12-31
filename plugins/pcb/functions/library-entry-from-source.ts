import type {
  LibraryKind,
  LibraryScope,
  LibrarySourceKind,
  LibraryTableEntry,
} from './library-manager';

export function libraryEntryFromSource(input: {
  source: LibrarySourceKind;
  uri: string;
  kind: LibraryKind;
  scope: LibraryScope;
  nickname?: string | undefined;
}): LibraryTableEntry {
  const uri = input.uri.trim();
  if (!uri) throw new Error('Library URI is required');
  if ((input.source === 'url' || input.source === 'git') && !/^https?:\/\//.test(uri)) {
    throw new Error(`${input.source} library source needs an http(s) URI`);
  }
  const base = uri.replace(/\/+$/, '').split('/').pop() ?? 'Library';
  const nickname =
    input.nickname?.trim() ||
    base
      .replace(/\.git$/i, '')
      .replace(/\.(kicad_sym|pretty|lib|mod)$/i, '')
      .replace(/[^A-Za-z0-9_.-]+/g, '_');
  return {
    nickname,
    uri,
    type: input.source === 'git' ? 'Github' : /\.(lib|mod)$/i.test(uri) ? 'Legacy' : 'KiCad',
    options: '',
    description: `Added from ${input.source}`,
    visible: true,
    kind: input.kind,
    scope: input.scope,
  };
}

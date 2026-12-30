import {
  type LibraryTableEntry,
  OFFICIAL_FOOTPRINT_LIBRARIES,
  OFFICIAL_SYMBOL_LIBRARIES,
} from './library-manager';

export function officialLibraryIndex(): LibraryTableEntry[] {
  return [
    ...OFFICIAL_SYMBOL_LIBRARIES.map((nickname) => ({
      nickname,
      uri: `\${KICAD9_SYMBOL_DIR}/${nickname}.kicad_sym`,
      type: 'KiCad',
      options: '',
      description: 'Official KiCad symbol library',
      visible: true,
      kind: 'symbol' as const,
      scope: 'global' as const,
    })),
    ...OFFICIAL_FOOTPRINT_LIBRARIES.map((nickname) => ({
      nickname,
      uri: `\${KICAD9_FOOTPRINT_DIR}/${nickname}.pretty`,
      type: 'KiCad',
      options: '',
      description: 'Official KiCad footprint library',
      visible: true,
      kind: 'footprint' as const,
      scope: 'global' as const,
    })),
  ];
}

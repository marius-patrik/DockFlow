export interface IconPackFile {
  /** File name, or relative path when the picker provides one. */
  name: string;
  text: string;
}

export interface IconPackIcon {
  id: string;
  name: string;
  svg: string;
}

export interface IconPackMapping {
  icon: string;
  color?: string | undefined;
}

export type IconPackSource = 'dockflow' | 'vscode-file' | 'vscode-product';

export interface ParsedIconPack {
  label: string;
  source: IconPackSource;
  icons: IconPackIcon[];
  panelMappings: Record<string, IconPackMapping>;
  fileMappings: Record<string, IconPackMapping>;
  /** Human-readable reasons for definitions/mappings not imported. */
  skipped: string[];
  /** VS Code theme document verbatim, for lossless re-export. */
  document?: Record<string, unknown> | undefined;
  /** Referenced assets not selected; definitions stay in `document`. */
  missingAssets?: string[] | undefined;
  /** Parts preserved in `document` but not rendered yet. */
  preserved?: string[] | undefined;
}

export interface IconPackDocument {
  format: 'dockflow-icon-pack';
  version: 1;
  label: string;
  icons: IconPackIcon[];
  panelMappings: Record<string, string | IconPackMapping>;
  fileMappings: Record<string, string | IconPackMapping>;
}

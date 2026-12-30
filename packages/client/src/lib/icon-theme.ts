export type { sanitizeSvg };

export interface CustomIcon {
  id: string;
  name: string;
  svg: string;
}

export interface IconMapping {
  icon: string;
  color?: string | undefined;
}

export interface IconTheme {
  uiPack: 'animated' | 'static' | 'codicons';
  filePack: 'brand' | 'generic' | 'seti';
  uiColorMode: 'inherit' | 'monochrome' | 'tint';
  fileColorMode: 'brand' | 'monochrome' | 'tint';
  uiTint: string;
  fileTint: string;
  size: number;
  strokeWidth: number;
  panelMappings: Record<string, IconMapping>;
  fileMappings: Record<string, IconMapping>;
  customIcons: CustomIcon[];
  /** VS Code icon-theme variant table to apply (light / highContrast). */
  variant: IconThemeVariant;
}

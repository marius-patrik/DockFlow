export type LibraryKind = 'symbol' | 'footprint';

export type LibraryScope = 'global' | 'project';

export interface LibraryTableEntry {
  nickname: string;
  uri: string;
  /** KiCad library type: KiCad, Legacy, Database, Github, … */
  type: string;
  options: string;
  description: string;
  visible: boolean;
  kind: LibraryKind;
  scope: LibraryScope;
}

export type LibrarySourceKind = 'file' | 'directory' | 'url' | 'git';

export interface LibraryIntegrityIssue {
  severity: 'error' | 'warning';
  nickname: string;
  message: string;
}

/** Official KiCad library index: nickname + stock URI, searchable. */
export const OFFICIAL_SYMBOL_LIBRARIES = [
  'Device',
  'power',
  'Amplifier_Operational',
  'Amplifier_Instrumentation',
  'Analog_ADC',
  'Analog_DAC',
  'Connector',
  'Connector_Generic',
  'Diode',
  'Driver_FET',
  'Driver_LED',
  'Interface_USB',
  'LED',
  'Logic_74xx',
  'MCU_Microchip_ATmega',
  'MCU_ST_STM32F1',
  'Memory_Flash',
  'Oscillator',
  'Regulator_Linear',
  'Regulator_Switching',
  'RF_Module',
  'Sensor_Temperature',
  'Switch',
  'Transistor_BJT',
  'Transistor_FET',
];

export const OFFICIAL_FOOTPRINT_LIBRARIES = [
  'Resistor_SMD',
  'Capacitor_SMD',
  'Inductor_SMD',
  'LED_SMD',
  'Diode_SMD',
  'Package_SO',
  'Package_QFP',
  'Package_DFN_QFN',
  'Package_BGA',
  'Package_DIP',
  'Connector_PinHeader_2.54mm',
  'Connector_USB',
  'Crystal',
  'Button_Switch_SMD',
  'MountingHole',
  'TestPoint',
];

export interface CatalogueItem {
  kind: LibraryKind;
  libId: string;
  library: string;
  name: string;
  description: string;
  keywords: string;
  fields: Record<string, string>;
  datasheet: string;
  footprint: string;
  model3d: string;
  pinCount: number;
  favourite: boolean;
  recentAt: number | null;
}

export interface UsageState {
  favourites: string[];
  recent: Array<{ libId: string; at: number }>;
}

export interface CatalogueFilters {
  kind?: LibraryKind | undefined;
  library?: string | undefined;
  /** Parametric field filters, e.g. { Value: '1k..10k', MPN: 'RC0603' }. */
  fields?: Record<string, string> | undefined;
  hasDatasheet?: boolean | undefined;
  hasModel3d?: boolean | undefined;
  favouritesOnly?: boolean | undefined;
}

export type PcmPackageType = 'symbol' | 'footprint' | '3d' | 'plugin' | 'fabrication';

export interface PcmVersion {
  version: string;
  /** Minimum KiCad version, e.g. "8.0". */
  kicadVersion: string;
  downloadUrl: string;
  sha256: string;
  downloadSize: number;
}

export interface PcmPackage {
  identifier: string;
  name: string;
  description: string;
  type: PcmPackageType;
  author: string;
  licence: string;
  tags: string[];
  versions: PcmVersion[];
}

export interface InstalledPackage {
  identifier: string;
  version: string;
  type: PcmPackageType;
  installedAt: number;
}

export const PCM_TYPES = new Set(['symbol', 'footprint', '3d', 'plugin', 'fabrication']);

export interface PcmPlan {
  action: 'install' | 'update' | 'remove' | 'none';
  identifier: string;
  fromVersion: string | null;
  toVersion: string | null;
  compatible: boolean;
  reason: string;
}

export { migrateLegacyFootprintLibrary } from './migrate-legacy-footprint-library';
export { migrateLegacySymbolLibrary } from './migrate-legacy-symbol-library';

import type { PinElectricalType } from '../symbol-library';

export interface ParsedPin {
  number: string;
  name: string;
  electricalType: PinElectricalType;
}

export interface SymbolIssue {
  severity: 'error' | 'warning';
  rule: string;
  message: string;
  pin?: string | undefined;
}

export interface FieldsTableRow {
  libId: string;
  reference: string;
  value: string;
  footprint: string;
  datasheet: string;
  description: string;
  keywords: string;
  pinCount: number;
}

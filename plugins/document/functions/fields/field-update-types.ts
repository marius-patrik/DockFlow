import type { DocumentField } from './field-types';

export interface CollectedField {
  field: DocumentField;
  blockIndex: number;
  index: number;
}

export type DocNode = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  [key: string]: unknown;
};

export interface FieldUpdateReport {
  instruction: string;
  before: string;
  after: string;
  locked: boolean;
}

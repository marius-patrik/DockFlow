import { parseCadVersionRowName } from './parse-cad-version-row-name';

export const isCadVersionRowName = (name: string): boolean => parseCadVersionRowName(name) !== null;

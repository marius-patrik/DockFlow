import type { SymbolIssue } from './parsed-pin';
import { resolveSymbol } from './resolve-symbol';
import { type EditableSymbol, type EditorPin, GRID } from './symbol-editor-types';

/** Pin checker + KLC-style symbol checker with severities. */
export function checkSymbol(symbol: EditableSymbol, library: EditableSymbol[] = []): SymbolIssue[] {
  const issues: SymbolIssue[] = [];
  const error = (rule: string, message: string, pin?: string) =>
    issues.push({ severity: 'error', rule, message, pin });
  const warning = (rule: string, message: string, pin?: string) =>
    issues.push({ severity: 'warning', rule, message, pin });
  if (!/^[A-Za-z0-9_+.-]+$/.test(symbol.name))
    error('name', `Invalid symbol name "${symbol.name}"`);
  if (!/^[A-Za-z#]+$/.test(symbol.referencePrefix))
    error('reference', `Reference prefix "${symbol.referencePrefix}" must be letters`);
  if (symbol.extends && library.length > 0 && !library.some((s) => s.libId === symbol.extends))
    error('extends', `Parent symbol ${symbol.extends} not found in library`);
  const resolved = resolveSymbol(symbol, library);
  if (resolved.pins.length === 0) error('pins', 'Symbol has no pins');
  const seen = new Map<string, EditorPin>();
  for (const pin of resolved.pins) {
    const key = `${pin.unit}:${pin.bodyStyle}:${pin.number}`;
    if (seen.has(key)) error('pin-duplicate', `Duplicate pin number ${pin.number}`, pin.number);
    seen.set(key, pin);
    if (!pin.number.trim()) error('pin-number', 'Pin with empty number', pin.number);
    if (!pin.name.trim()) warning('pin-name', `Pin ${pin.number} has no name`, pin.number);
    if (
      Math.abs(pin.x / GRID - Math.round(pin.x / GRID)) > 0.01 ||
      Math.abs(pin.y / GRID - Math.round(pin.y / GRID)) > 0.01
    )
      warning('pin-grid', `Pin ${pin.number} is off the 1.27 mm grid`, pin.number);
    if (pin.length <= 0)
      error('pin-length', `Pin ${pin.number} has non-positive length`, pin.number);
    if (
      (pin.electricalType === 'power_in' || pin.electricalType === 'power_out') &&
      pin.name === '~'
    )
      warning('power-name', `Power pin ${pin.number} should be named for its net`, pin.number);
    const alternateNames = new Set<string>();
    for (const alternate of pin.alternates) {
      if (alternateNames.has(alternate.name))
        error(
          'pin-alternate',
          `Duplicate alternate ${alternate.name} on pin ${pin.number}`,
          pin.number,
        );
      alternateNames.add(alternate.name);
    }
  }
  if (!symbol.description.trim()) warning('description', 'Missing description (KLC)');
  if (!symbol.keywords.trim()) warning('keywords', 'Missing keywords (KLC)');
  if (!symbol.footprint.trim() && symbol.footprintFilters.length === 0)
    warning('footprint', 'No footprint or footprint filters');
  if (!symbol.datasheet.trim() || symbol.datasheet === '~')
    warning('datasheet', 'No datasheet link');
  const fieldNames = new Set<string>();
  for (const field of symbol.fields) {
    if (fieldNames.has(field.name)) error('field-duplicate', `Duplicate field ${field.name}`);
    fieldNames.add(field.name);
  }
  return issues;
}

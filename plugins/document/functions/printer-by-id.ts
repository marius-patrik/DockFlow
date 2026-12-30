import { PRINTERS, type PrinterProperties } from './printing';

export function printerById(id: unknown): PrinterProperties {
  return PRINTERS.find((printer) => printer.id === id) ?? PRINTERS[0]!;
}

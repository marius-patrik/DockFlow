import { existsSync } from 'node:fs';
import { kernelPython } from './cad-kernel-kernel-python';
import { kernelScript } from './cad-kernel-kernel-script';

export function cadKernelInstalled(): boolean {
  return existsSync(kernelPython()) && existsSync(kernelScript());
}

import type { PackageTarget } from './package-inventory';

export const pluginTarget = (name: string): PackageTarget => `plugins/${name}` as PackageTarget;

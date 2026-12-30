import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BASE_DIR_RE,
  type BaseBackupManifest,
  type PitrConfig,
  type PitrPrunePlan,
} from './pitr-core';
import { planPitrPrune } from './plan-pitr-prune';

export function readPitrPrunePlan(config: PitrConfig, now?: Date): PitrPrunePlan {
  const baseEntries = existsSync(config.baseDir)
    ? readdirSync(config.baseDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && BASE_DIR_RE.test(entry.name))
        .map((entry) => {
          const manifestPath = path.join(config.baseDir, `${entry.name}.manifest.json`);
          let startWalFile: string | null = null;
          if (existsSync(manifestPath)) {
            try {
              const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BaseBackupManifest;
              startWalFile = manifest.startWalFile;
            } catch {
              startWalFile = null;
            }
          }
          return { name: entry.name, startWalFile };
        })
    : [];
  const walFiles = existsSync(config.walDir) ? readdirSync(config.walDir) : [];
  return planPitrPrune({ config, baseEntries, walFiles, now });
}

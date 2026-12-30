import { writeFileSync } from 'node:fs';
import type { ProvisionArtifact } from './provision-tools';
import { sha256Hex } from './sha256-hex';

export async function downloadVerified(artifact: ProvisionArtifact, dest: string): Promise<void> {
  const response = await fetch(artifact.url);
  if (!response.ok) throw new Error(`download failed ${response.status}: ${artifact.url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const actual = sha256Hex(bytes);
  if (actual !== artifact.sha256) {
    throw new Error(
      `sha256 mismatch for ${artifact.url}: expected ${artifact.sha256}, got ${actual}; installing nothing`,
    );
  }
  writeFileSync(dest, bytes);
}

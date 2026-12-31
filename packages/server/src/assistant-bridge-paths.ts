import path from 'node:path';
import { assistantBridgeDir } from './assistant-bridge-dir';

export function bridgePaths() {
  const base = assistantBridgeDir();
  return {
    base,
    inbox: path.join(base, 'inbox'),
    outbox: path.join(base, 'outbox'),
    processed: path.join(base, 'processed'),
  };
}

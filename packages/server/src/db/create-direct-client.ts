import { Client } from 'pg';
import {
  type DirectClientPurpose,
  resolveDirectClientConfig,
} from './resolve-direct-client-config';

/** A dedicated direct `pg` client, or null when no database is configured. */
export function createDirectClient(purpose: DirectClientPurpose): Client | null {
  const config = resolveDirectClientConfig(process.env, purpose);
  return config ? new Client(config) : null;
}

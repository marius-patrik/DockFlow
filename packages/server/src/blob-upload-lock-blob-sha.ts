import { sql } from 'drizzle-orm';
import type { Db } from './blob-upload';

export async function lockBlobSha(tx: { execute: Db['execute'] }, sha256: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`dockflow-blob:${sha256}`}))`);
}

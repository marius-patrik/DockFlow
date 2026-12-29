/**
 * What one-click delete must remove: the folder always, plus the
 * seeded chat and database table only when this device created them
 * (a pre-existing `sample_tasks` table is never dropped).
 */
export interface SampleMarker {
  dir: string;
  conversationId: number | null;
  tableCreated: boolean;
}

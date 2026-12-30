import { SECONDARY_SIDEBAR_GROUP_ID } from './edge-areas';

export function isSidebarGroupId(id: string): boolean {
  return id.startsWith(SECONDARY_SIDEBAR_GROUP_ID);
}

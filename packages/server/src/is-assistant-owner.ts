import { accountRoleFor } from './account-role-for';

/** Is this user the assistant owner? Stored owner role, bootstrap fallback. */
export async function isAssistantOwner(candidate: { id: string; email: string }): Promise<boolean> {
  return (await accountRoleFor(candidate)) === 'owner';
}

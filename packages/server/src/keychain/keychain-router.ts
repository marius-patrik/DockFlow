import { t } from '../procedure';
import { hibpProcedures } from './hibp-procedures';
import { itemProcedures } from './item-procedures';
import { vaultProcedures } from './vault-procedures';

export const keychainRouter = t.router({
  vault: vaultProcedures,
  items: itemProcedures,
  hibp: hibpProcedures,
});

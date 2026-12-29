import { t } from '../procedure';
import { hibpProcedures } from './hibp-procedures';
import { itemProcedures } from './item-procedures';
import { shareProcedures } from './share-procedures';
import { vaultProcedures } from './vault-procedures';

export const keychainRouter = t.router({
  vault: vaultProcedures,
  items: itemProcedures,
  hibp: hibpProcedures,
  shares: shareProcedures,
});

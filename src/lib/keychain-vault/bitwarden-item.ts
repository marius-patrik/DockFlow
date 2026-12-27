export interface BitwardenItem {
  type?: number;
  name?: string;
  folderId?: string | null;
  favorite?: boolean;
  notes?: string | null;
  login?: {
    username?: string | null;
    password?: string | null;
    totp?: string | null;
    uris?: Array<{ uri?: string | null }> | null;
  } | null;
  card?: {
    cardholderName?: string | null;
    number?: string | null;
    expMonth?: string | null;
    expYear?: string | null;
    code?: string | null | undefined;
  } | null;
  identity?: Record<string, string | null | undefined> | null;
}

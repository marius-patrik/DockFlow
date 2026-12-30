/**
 * Encrypted OpenSubtitles credential shape (stored as the service-key
 * value, AES-GCM per account): the API key (search) plus the account
 * password (download login). The username is non-secret config.
 * Encoding is compact JSON so the one encrypted value holds the pair;
 * a plain value reads as a bare API key.
 */
export interface OpenSubtitlesCredential {
  apiKey?: string;
  password?: string;
}

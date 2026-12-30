export interface ProviderSubtitleResult {
  fileId: number;
  language: string | null;
  release: string;
  downloads: number;
  rating: number;
  hearingImpaired: boolean;
  foreignPartsOnly: boolean;
  hashMatch: boolean;
}

export interface ProviderCredentials {
  apiKey: string | null;
  username: string | null;
  password: string | null;
}

export type ProviderCredentialSource = 'user' | null;

export interface ProviderConfigStatus {
  /** Search needs only an API key. */
  searchConfigured: boolean;
  /** Download additionally needs the provider account login. */
  downloadConfigured: boolean;
  apiKeySource: ProviderCredentialSource;
  accountSource: ProviderCredentialSource;
  /** True when the caller has any credential saved on their account. */
  userConfigured: boolean;
}

export interface CaptionStatus {
  cea608: boolean;
  cea708: boolean;
  teletext: boolean;
  embeddedFonts: Array<{ index: number; codec: string; title: string | null }>;
  notes: string[];
}

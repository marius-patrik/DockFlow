/** Locations GitHub recognises for a security policy, in lookup order. */
export const SECURITY_POLICY_PATHS = [
  'SECURITY.md',
  '.github/SECURITY.md',
  'docs/SECURITY.md',
] as const;

export const DEPENDABOT_CONFIG_PATH = '.github/dependabot.yml';

export interface SbomPackage {
  name: string;
  version: string;
  /** Package URL (purl) when the SBOM carries one. */
  purl: string | null;
  license: string | null;
  supplier: string | null;
}

export interface ParsedSbom {
  documentName: string;
  packages: SbomPackage[];
  /** Total packages in the SBOM, before any caller-side cap. */
  total: number;
}

export interface RawSbomPackage {
  name?: unknown | undefined;
  versionInfo?: unknown;
  licenseConcluded?: unknown;
  licenseDeclared?: unknown;
  supplier?: unknown;
  externalRefs?: Array<{ referenceType?: unknown; referenceLocator?: unknown }>;
}

export interface DependencyChangeSummary {
  added: number;
  removed: number;
  vulnerable: number;
  /** Added dependencies carrying a known vulnerability. */
  vulnerableAdded: string[];
}

export interface BypassRequest {
  id: number;
  number: number;
  status: string;
  requester: string;
  comment: string;
  secretTypes: string[];
  locations: string[];
  createdAt: string | null;
  expiresAt: string | null;
  responses: Array<{ id: number; reviewer: string; status: string; createdAt: string | null }>;
}
export { defaultDependabotConfig } from '../../../packages/lib/src/github-security';
export { validateDependabotConfig } from '../../../packages/lib/src/github-security';
export { defaultSecurityPolicy } from '../../../packages/lib/src/github-security';

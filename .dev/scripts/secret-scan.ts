/**
 * Secret scan (.agents/plans/autonomy.md item 11): deterministic,
 * no-dependency gate against committing credentials — the check that
 * must pass before any push, especially the public DockFlow repo.
 *
 *   bun .dev/scripts/secret-scan.ts            tracked files in working tree
 *   bun .dev/scripts/secret-scan.ts --history  + every blob reachable from
 *                                         any ref + commit messages
 *   bun .dev/scripts/secret-scan.ts --json
 *
 * Findings print rule + path + line + a short hash fingerprint of the
 * matched value — never the value itself. Zero findings required,
 * no baseline/allowlist (2026-12-29). Verify runs the
 * tracked-files mode; --history is the pre-push sweep.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { credentialFilenameRule } from './credential-filename-rule';
import { findingKey } from './finding-key';
import { isPlaceholderValue } from './is-placeholder-value';
import { scanText } from './scan-text';
import { fingerprint } from './secret-scan-fingerprint';
import { gitSync } from './secret-scan-git-sync';
import { shannonEntropy } from './shannon-entropy';

function scanTracked(root: string): { findings: SecretFinding[]; scanned: number } {
  const files = gitSync(root, ['ls-files', '-z']).toString().split('\0').filter(Boolean);
  const findings: SecretFinding[] = [];
  let scanned = 0;
  for (const file of files) {
    const nameRule = credentialFilenameRule(file);
    if (nameRule) {
      findings.push({ rule: nameRule, path: file, line: 0, fingerprint: fingerprint(file) });
      continue;
    }
    const full = path.join(root, file);
    if (!existsSync(full)) continue;
    const stat = statSync(full);
    // Tracked symlinks can point at directories (root `docs` ->
    // `.agents/requirements`); only regular files carry scannable content.
    if (!stat.isFile() || stat.size > MAX_BYTES) continue;
    scanned++;
    findings.push(...scanText(file, readFileSync(full, 'utf8')));
  }
  return { findings, scanned };
}

function scanHistory(root: string): { findings: SecretFinding[]; scanned: number } {
  // Every blob reachable from any ref, deduped by object id, with the
  // first path it was seen at. cat-file --batch streams contents so
  // memory stays bounded by the largest single blob we accept.
  const objects = gitSync(root, ['rev-list', '--objects', '--all']).toString().split('\n');
  const pathByOid = new Map<string, string>();
  for (const line of objects) {
    const space = line.indexOf(' ');
    if (space === -1) continue;
    const oid = line.slice(0, space);
    if (!pathByOid.has(oid)) pathByOid.set(oid, line.slice(space + 1));
  }
  const checks = gitSync(
    root,
    ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'],
    [...pathByOid.keys()].join('\n'),
  )
    .toString()
    .split('\n');
  const blobs: { oid: string; size: number }[] = [];
  for (const line of checks) {
    const [oid, type, size] = line.split(' ');
    if (oid && type === 'blob' && Number(size) <= MAX_BYTES)
      blobs.push({ oid, size: Number(size) });
  }
  const findings: SecretFinding[] = [];
  const chunk = 2000;
  for (let i = 0; i < blobs.length; i += chunk) {
    const slice = blobs.slice(i, i + chunk);
    const out = gitSync(root, ['cat-file', '--batch'], slice.map((b) => b.oid).join('\n'));
    let offset = 0;
    for (const blob of slice) {
      const headerEnd = out.indexOf(0x0a, offset);
      const content = out.subarray(headerEnd + 1, headerEnd + 1 + blob.size);
      offset = headerEnd + 1 + blob.size + 1; // trailing LF after contents
      const filePath = pathByOid.get(blob.oid) ?? blob.oid;
      findings.push(...scanText(filePath, content.toString('utf8')));
    }
  }
  const messages = gitSync(root, ['log', '--all', '--format=%B%x00']).toString();
  findings.push(...scanText('(commit messages)', messages));
  // Same secret in many historical versions of one file = one finding.
  const deduped = [...new Map(findings.map((f) => [findingKey(f), f])).values()];
  return { findings: deduped, scanned: blobs.length };
}

export interface SecretFinding {
  rule: string;
  path: string;
  line: number;
  fingerprint: string;
}

const MAX_BYTES = 1024 * 1024;

export const PLACEHOLDER =
  /(example|placeholder|changeme|change-me|your[-_]|xxx+|\.\.\.|<[^>]+>|\$\{|process\.env|import\.meta|dummy|sample|redacted|not[-_ ]?a[-_ ]?secret|test[-_]?only)/i;

interface Rule {
  id: string;
  /** Cheap substring prefilter; the regex only runs when present. */
  trigger: string | string[];
  pattern: RegExp;
  /** Return false to treat this match as a placeholder, not a finding. */
  accept?: (match: RegExpExecArray) => boolean;
}

export const RULES: Rule[] = [
  {
    id: 'private-key',
    trigger: 'PRIVATE KEY',
    pattern: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----(?:\s|\\n)+[A-Za-z0-9+/=]{40,}/g,
  },
  { id: 'aws-access-key', trigger: ['AKIA', 'ASIA'], pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { id: 'github-token', trigger: 'gh', pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { id: 'github-pat', trigger: 'github_pat_', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { id: 'gitlab-token', trigger: 'glpat-', pattern: /\bglpat-[\w-]{20,}\b/g },
  { id: 'slack-token', trigger: 'xox', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
  { id: 'google-api-key', trigger: 'AIza', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  {
    id: 'stripe-key',
    trigger: ['_live_', '_test_'],
    pattern: /\b[sr]k_(?:live|test)_[0-9a-zA-Z]{16,}\b/g,
  },
  { id: 'npm-token', trigger: 'npm_', pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { id: 'pypi-token', trigger: 'pypi-', pattern: /\bpypi-[\w-]{20,}\b/g },
  {
    id: 'ai-provider-key',
    trigger: 'sk-',
    pattern: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}\b/g,
    accept: (m) => shannonEntropy(m[0]) > 3.5,
  },
  {
    id: 'jwt',
    trigger: 'eyJ',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  },
  {
    id: 'url-credentials',
    trigger: '://',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/([^/\s:@'"]+):([^/\s@'"]+)@([^\s/'":]+)/gi,
    accept: (m) => {
      const [, user, password, host] = m;
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
      if (!password || password === user) return false;
      return (
        password.length >= 8 &&
        !PLACEHOLDER.test(password) &&
        /[a-zA-Z]/.test(password) &&
        /[0-9]/.test(password)
      );
    },
  },
  {
    id: 'generic-assignment',
    trigger: ['secret', 'password', 'passwd', 'api', 'token'],
    pattern:
      /\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token|secret|password|passwd)\b\s*[:=]\s*['"`]([^'"`\s]{16,})['"`]/gi,
    accept: (m) => !isPlaceholderValue(m[1]!) && shannonEntropy(m[1]!) > 3.5,
  },
];

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const history = process.argv.includes('--history');
  const asJson = process.argv.includes('--json');
  const tracked = scanTracked(root);
  const all = history ? scanHistory(root) : { findings: [], scanned: 0 };
  const findings = [...tracked.findings, ...all.findings];
  const deduped = [...new Map(findings.map((f) => [findingKey(f), f])).values()];

  if (asJson) {
    console.log(
      JSON.stringify(
        { scannedTracked: tracked.scanned, scannedBlobs: all.scanned, findings: deduped },
        null,
        2,
      ),
    );
  } else {
    for (const f of deduped) {
      console.log(`FAIL ${f.rule} ${f.path}:${f.line} (fingerprint ${f.fingerprint})`);
    }
    console.log(
      `secret-scan: ${tracked.scanned} tracked files${history ? ` + ${all.scanned} history blobs` : ''}, ${deduped.length} finding(s) (must be 0)`,
    );
  }
  if (deduped.length) process.exit(1);
}

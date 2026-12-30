/**
 * Smoke: keychain bridge trust-boundary validation.
 * Contract: .agents/notes/requirements/browser-keychain-trust-boundary.md
 */

import { isPublicSuffix } from '../../packages/client/src/lib/is-public-suffix';
import { isKeychainBridgeMessage } from '../../packages/client/src/lib/keychain-passkey';
import { matchHost } from '../../packages/client/src/lib/match-host';
import { matchItemHostToPageHost } from '../../packages/client/src/lib/match-item-host-to-page-host';
import { normalizeHost } from '../../packages/client/src/lib/normalize-host';
import { registrableDomain } from '../../packages/client/src/lib/registrable-domain';
import { rpIdValidForHost } from '../../packages/client/src/lib/rp-id-valid-for-host';
import { trustedPageUrl } from '../../packages/client/src/lib/trusted-page-url';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}: ${JSON.stringify(actual)}`);
}

// Host normalisation
check('trailing dot', normalizeHost('Example.COM.'), 'example.com');
check('idna', normalizeHost('münchen.de'), 'xn--mnchen-3ya.de');
check('path rejected', normalizeHost('example.com/path'), null);

// Public suffixes / registrable domain
check('github.io suffix', isPublicSuffix('github.io'), true);
check('tenant registrable', registrableDomain('alice.github.io'), 'alice.github.io');
check('co.uk registrable', registrableDomain('www.example.co.uk'), 'example.co.uk');
check('subdomain registrable', registrableDomain('a.b.example.com'), 'example.com');

// Autofill matching: exact + page-subdomain only
check('exact', matchItemHostToPageHost('example.com', 'example.com'), 'exact');
check('page subdomain', matchItemHostToPageHost('example.com', 'login.example.com'), 'subdomain');
check('reverse rejected', matchItemHostToPageHost('login.example.com', 'example.com'), 'none');
check('sibling rejected', matchItemHostToPageHost('alice.example.com', 'bob.example.com'), 'none');
check(
  'github tenants isolated',
  matchItemHostToPageHost('alice.github.io', 'bob.github.io'),
  'none',
);
check('suffix item rejected', matchItemHostToPageHost('github.io', 'alice.github.io'), 'none');
check('matchHost urls', matchHost(['https://example.com/login'], 'login.example.com'), 'subdomain');
check('matchHost sibling', matchHost(['https://alice.github.io'], 'bob.github.io'), 'none');

// rpId binding
check('rpId exact', rpIdValidForHost('example.com', 'example.com'), true);
check('rpId parent', rpIdValidForHost('example.com', 'login.example.com'), true);
check('rpId other site', rpIdValidForHost('bank.com', 'evil.com'), false);
check('rpId subdomain of page', rpIdValidForHost('login.example.com', 'example.com'), false);
check('rpId public suffix', rpIdValidForHost('github.io', 'alice.github.io'), false);
check('rpId tenant', rpIdValidForHost('alice.github.io', 'alice.github.io'), true);
check('rpId localhost', rpIdValidForHost('localhost', 'localhost'), true);

// Page identity gate
check('https trusted', trustedPageUrl('https://example.com/')?.hostname, 'example.com');
check('http remote rejected', trustedPageUrl('http://example.com/'), null);
check('http localhost trusted', trustedPageUrl('http://localhost:3000/')?.hostname, 'localhost');
check('about rejected', trustedPageUrl('about:newtab'), null);

// Message shape
check(
  'valid message',
  isKeychainBridgeMessage({
    source: 'dockflow-keychain',
    id: 'x',
    kind: 'passkey-get',
    request: {},
  }),
  true,
);
check(
  'unknown kind rejected',
  isKeychainBridgeMessage({ source: 'dockflow-keychain', id: 'x', kind: 'steal', request: {} }),
  false,
);
check(
  'missing request rejected',
  isKeychainBridgeMessage({ source: 'dockflow-keychain', id: 'x', kind: 'passkey-get' }),
  false,
);

if (failures > 0) {
  console.error(`keychain-bridge-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('keychain-bridge-smoke: all ok');

/**
 * Shared e2e test account for .dev/scripts/e2e-flow.ts (signs in) and
 * .dev/scripts/ci-seed-e2e.ts (creates it + grants host access in CI).
 * One definition so the two can never drift apart.
 *
 * The password is a test-only placeholder, not a credential: it only
 * ever guards a throwaway account on a local/CI database. Override
 * with DOCKFLOW_E2E_PASSWORD where a pre-existing test account uses a
 * different password (e.g. a long-lived dev database).
 */
export const E2E_EMAIL = 'e2e-test@example.com';
export const E2E_PASSWORD = process.env.DOCKFLOW_E2E_PASSWORD ?? 'e2e-test-only-password-1';

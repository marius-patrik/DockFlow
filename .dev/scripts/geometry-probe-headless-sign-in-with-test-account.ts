import { E2E_EMAIL, E2E_PASSWORD } from './e2e-account';
import type { Page } from './geometry-probe-headless';

export async function signInWithTestAccount(page: Page): Promise<void> {
  const signIn = page.locator('button', { hasText: 'Sign in' }).first();
  if ((await signIn.count().catch(() => 0)) === 0) return;
  await signIn.evaluate((el: HTMLElement) => el.click()).catch(() => undefined);
  const email = page.locator('#auth-email');
  const shown = await email
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  if (!shown) return;
  await email.fill(E2E_EMAIL);
  await page.locator('#auth-password').fill(E2E_PASSWORD);
  await page
    .locator('button[type="submit"]')
    .first()
    .click()
    .catch(() => undefined);
  await page.waitForTimeout(3000);
}

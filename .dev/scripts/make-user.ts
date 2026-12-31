import { factorySuffix } from './factory-suffix';

export function makeUser(domain = 'dbtest') {
  const id = factorySuffix(domain);
  return { id, name: `DB Test ${id}`, email: `${id}@test.invalid`, emailVerified: true };
}

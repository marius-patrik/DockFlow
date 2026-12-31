import { jsonObjectInput, jsonValueInput } from '../../packages/server/src/bounded-json';
import { jsonObjectWithinBytes } from '../../packages/server/src/json-object-within-bytes';
import { jsonValueWithinBytes } from '../../packages/server/src/json-value-within-bytes';

let failures = 0;
function check(name: string, condition: boolean) {
  if (!condition) {
    failures += 1;
    console.error(`FAIL ${name}`);
  }
}

check('object ok', jsonObjectInput.safeParse({ a: [1, 'x', null, { b: true }] }).success);
check('array as object rejected', !jsonObjectInput.safeParse([1, 2]).success);
check('undefined value rejected', !jsonObjectInput.safeParse({ a: undefined }).success);
check('function rejected', !jsonValueInput.safeParse(() => 1).success);
check('NaN rejected', !jsonValueInput.safeParse(Number.NaN).success);
check('bigint rejected', !jsonValueInput.safeParse(1n).success);

let deep: unknown = 'leaf';
for (let i = 0; i < 40; i += 1) deep = { next: deep };
check('excess depth rejected', !jsonValueInput.safeParse(deep).success);

let shallow: unknown = 'leaf';
for (let i = 0; i < 10; i += 1) shallow = { next: shallow };
check('moderate depth ok', jsonValueInput.safeParse(shallow).success);

check('byte cap ok', jsonObjectWithinBytes(1024).safeParse({ a: 'x'.repeat(100) }).success);
check('byte cap rejected', !jsonObjectWithinBytes(64).safeParse({ a: 'x'.repeat(100) }).success);
check('value byte cap rejected', !jsonValueWithinBytes(8).safeParse('x'.repeat(100)).success);
check('long key rejected', !jsonObjectInput.safeParse({ ['k'.repeat(600)]: 1 }).success);

if (failures > 0) {
  console.error(`bounded-json-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('bounded-json-smoke: all ok');

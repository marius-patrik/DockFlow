import { describe, expect, test } from 'bun:test';
import { itemCreationGuidance } from '@dockflow/plugin-keychain/functions/keychain-guidance/item-creation-guidance';
import { KEYCHAIN_ITEM_TYPES } from '@dockflow/plugin-keychain/functions/keychain-types';

describe('itemCreationGuidance', () => {
  test('every item type gets a purpose and concrete steps', () => {
    for (const type of KEYCHAIN_ITEM_TYPES) {
      const guidance = itemCreationGuidance(type);
      expect(guidance.purposeKey).toBe(`keychain.guidance.${type}.purpose`);
      expect(guidance.stepKeys.length).toBeGreaterThanOrEqual(2);
      for (const key of guidance.stepKeys) {
        expect(key.startsWith(`keychain.guidance.${type}.`)).toBe(true);
      }
    }
  });

  test('guidance keys are unique across types', () => {
    const keys = KEYCHAIN_ITEM_TYPES.flatMap((type) => {
      const guidance = itemCreationGuidance(type);
      return [guidance.purposeKey, ...guidance.stepKeys];
    });
    expect(new Set(keys).size).toBe(keys.length);
  });
});

import { describe, expect, test } from 'bun:test';
import { parentalPinErrors } from '../../../packages/client/src/lib/parental-pin-errors';

const args = { label: 'Parental PIN (4-8 digits)', message: 'Enter a PIN of 4 to 8 digits.' };

describe('parental PIN form', () => {
  test('a 4-digit PIN submits', () => {
    expect(parentalPinErrors({ ...args, pin: '1234' })).toEqual([]);
  });

  test('an 8-digit PIN submits', () => {
    expect(parentalPinErrors({ ...args, pin: '12345678' })).toEqual([]);
  });

  test('a blank PIN explains itself and names the field to focus', () => {
    const errors = parentalPinErrors({ ...args, pin: '' });
    expect(errors).toHaveLength(1);
    expect(errors[0]?.fieldId).toBe('video-privacy-pin');
    expect(errors[0]?.message).toContain('4 to 8 digits');
  });

  test('a short PIN explains itself', () => {
    expect(parentalPinErrors({ ...args, pin: '12' })).toHaveLength(1);
  });
});

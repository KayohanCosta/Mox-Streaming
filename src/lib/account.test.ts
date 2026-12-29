import { describe, expect, it } from 'vitest';
import { isEntitled, isValidEmail, passwordIssue } from './account';

describe('account rules', () => {
  it('validates e-mail shape', () => {
    expect(isValidEmail('a@b.com')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('sem arroba')).toBe(false);
  });
  it('requires 10+ chars and at most 4 equal chars in a row', () => {
    expect(passwordIssue('curta123')).toMatch(/10 caracteres/);
    expect(passwordIssue('aaaaabcdefgh')).toMatch(/iguais/);
    expect(passwordIssue('aaaabcdefgh')).toBeNull();
    expect(passwordIssue('uma-senha-boa-9')).toBeNull();
  });
  it('is entitled only while the subscription has not expired', () => {
    const now = Date.parse('2026-12-24T00:00:00Z');
    expect(isEntitled(null, now)).toBe(false);
    expect(isEntitled({ plan_id: 'premium', billing: 'monthly', expires_at: '2026-12-25T00:00:00Z' }, now)).toBe(true);
    expect(isEntitled({ plan_id: 'premium', billing: 'monthly', expires_at: '2026-12-23T00:00:00Z' }, now)).toBe(false);
  });
});

describe('plan follows the account', () => {
  it('stores the real plan for ads only while the subscription is valid', async () => {
    const { getPlan, setPlan } = await import('./ads');
    setPlan('premium');
    expect(getPlan()).toBe('premium');
    expect(isEntitled({ plan_id: 'essencial', billing: 'monthly', expires_at: new Date(Date.now() - 1000).toISOString() })).toBe(false);
  });
});

import { parseRecoveryHash } from './account';
describe('recovery link', () => {
  it('reads the tokens of a recovery link', () => {
    expect(parseRecoveryHash('#access_token=a&refresh_token=r&type=recovery')).toEqual({ accessToken: 'a', refreshToken: 'r' });
  });
  it('flags an expired link and ignores unrelated hashes', () => {
    expect(parseRecoveryHash('#error=access_denied&error_code=otp_expired')).toEqual({ expired: true });
    expect(parseRecoveryHash('#secao')).toBeNull();
    expect(parseRecoveryHash('#access_token=a&refresh_token=r&type=signup')).toBeNull();
  });
});

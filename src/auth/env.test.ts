import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('validateEnv', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns credentials when all vars are set', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'test-id');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('GOOGLE_CALENDAR_REFRESH_TOKEN', 'test-token');

    const { validateEnv } = await import('./env.js');
    const creds = validateEnv();
    expect(creds).toEqual({
      clientId: 'test-id',
      clientSecret: 'test-secret',
      refreshToken: 'test-token',
    });
  });

  it('throws EnvValidationError listing ALL missing vars', async () => {
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;

    const { validateEnv, EnvValidationError } = await import('./env.js');
    try {
      validateEnv();
      expect.fail('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as any).missing).toEqual([
        'GOOGLE_CALENDAR_CLIENT_ID',
        'GOOGLE_CALENDAR_CLIENT_SECRET',
        'GOOGLE_CALENDAR_REFRESH_TOKEN',
      ]);
      expect((error as Error).message).toContain('GOOGLE_CALENDAR_CLIENT_ID');
      expect((error as Error).message).toContain('GOOGLE_CALENDAR_REFRESH_TOKEN');
    }
  });

  it('lists only the missing vars (not all)', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'present');
    delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
    delete process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;

    const { validateEnv } = await import('./env.js');
    try {
      validateEnv();
      expect.fail('should have thrown');
    } catch (error) {
      expect((error as any).missing).toEqual([
        'GOOGLE_CALENDAR_CLIENT_SECRET',
        'GOOGLE_CALENDAR_REFRESH_TOKEN',
      ]);
      expect((error as any).missing).not.toContain('GOOGLE_CALENDAR_CLIENT_ID');
    }
  });
});

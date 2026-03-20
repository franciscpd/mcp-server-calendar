import { describe, it, expect, vi } from 'vitest';

vi.mock('../utils/logger.js', () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));

vi.mock('googleapis', () => {
  const mockCalendarList = { list: vi.fn() };
  const mockCalendar = { calendarList: mockCalendarList };
  return {
    google: { calendar: vi.fn(() => mockCalendar) },
    _mockCalendarList: mockCalendarList,
  };
});

vi.mock('google-auth-library', () => {
  const originalRefreshAccessToken = vi.fn();
  const _mockAuth = {
    setCredentials: vi.fn(),
    refreshAccessToken: originalRefreshAccessToken,
    on: vi.fn(),
  };
  return {
    OAuth2Client: vi.fn(function () {
      return {
        setCredentials: _mockAuth.setCredentials,
        refreshAccessToken: originalRefreshAccessToken,
        on: _mockAuth.on,
      };
    }),
    _mockAuth,
  };
});

import { createCalendarClient, validateCredentials, CredentialValidationError } from './client.js';
import type { CalendarCredentials } from './env.js';

const creds: CalendarCredentials = {
  clientId: 'test-id',
  clientSecret: 'test-secret',
  refreshToken: 'test-token',
};

describe('createCalendarClient', () => {
  it('returns calendar and auth objects', () => {
    const client = createCalendarClient(creds);
    expect(client).toHaveProperty('calendar');
    expect(client).toHaveProperty('auth');
  });

  it('sets refresh token on the auth client', async () => {
    const { OAuth2Client } = await import('google-auth-library');
    createCalendarClient(creds);
    const mockInstance = (OAuth2Client as any).mock.results[0].value;
    expect(mockInstance.setCredentials).toHaveBeenCalledWith({
      refresh_token: 'test-token',
    });
  });

  it('wraps refreshAccessToken with mutex', async () => {
    const client = createCalendarClient(creds);
    const { _mockAuth } = await import('google-auth-library') as any;
    expect(client.auth.refreshAccessToken).not.toBe(_mockAuth.refreshAccessToken);
  });
});

describe('validateCredentials', () => {
  it('returns email on successful validation', async () => {
    const { _mockCalendarList } = await import('googleapis') as any;
    _mockCalendarList.list.mockResolvedValueOnce({
      data: {
        items: [{ id: 'user@gmail.com', summary: 'My Calendar', primary: true }],
      },
    });

    const client = createCalendarClient(creds);
    const email = await validateCredentials(client.calendar);
    expect(email).toBe('user@gmail.com');
  });

  it('throws CredentialValidationError with generic message on failure', async () => {
    const { _mockCalendarList } = await import('googleapis') as any;
    _mockCalendarList.list.mockRejectedValueOnce(new Error('secret-token-value'));

    const client = createCalendarClient(creds);
    try {
      await validateCredentials(client.calendar);
      expect.fail('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(CredentialValidationError);
      expect((error as Error).message).toContain('Failed to validate Google Calendar credentials');
      expect((error as Error).message).not.toContain('secret-token-value');
    }
  });
});

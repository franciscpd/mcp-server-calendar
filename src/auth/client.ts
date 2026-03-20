import { OAuth2Client } from 'google-auth-library';
import { google, calendar_v3 } from 'googleapis';
import { Mutex } from 'async-mutex';
import { logger } from '../utils/logger.js';
import type { CalendarCredentials } from './env.js';

export interface CalendarClient {
  calendar: calendar_v3.Calendar;
  auth: OAuth2Client;
}

const refreshMutex = new Mutex();

export function createCalendarClient(credentials: CalendarCredentials): CalendarClient {
  const auth = new OAuth2Client(credentials.clientId, credentials.clientSecret);
  auth.setCredentials({ refresh_token: credentials.refreshToken });

  const originalRefresh = auth.refreshAccessToken.bind(auth);
  auth.refreshAccessToken = () =>
    refreshMutex.runExclusive(() => originalRefresh());

  auth.on('tokens', () => {
    logger.debug('Access token refreshed');
  });

  const calendar = google.calendar({ version: 'v3', auth });

  return { calendar, auth };
}

export class CredentialValidationError extends Error {
  constructor() {
    super(
      'Failed to validate Google Calendar credentials. ' +
      'Check that your OAuth2 credentials are correct and the Calendar API is enabled in your Google Cloud project.',
    );
    this.name = 'CredentialValidationError';
  }
}

export async function validateCredentials(
  calendar: calendar_v3.Calendar,
): Promise<string> {
  try {
    const response = await calendar.calendarList.list({ maxResults: 10 });
    const primary = response.data.items?.find((c) => c.primary);
    const email = primary?.id ?? response.data.items?.[0]?.id ?? 'unknown';
    logger.info(`Authenticated as ${email}`);
    return email;
  } catch {
    throw new CredentialValidationError();
  }
}

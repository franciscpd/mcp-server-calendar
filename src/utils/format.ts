import type { calendar_v3 } from 'googleapis';

export interface FormattedEvent {
  id: string | null; summary: string | null;
  start: string | null; end: string | null;
  location: string | null; description: string | null;
  attendeesCount: number; status: string | null; hangoutLink: string | null;
}

export interface FormattedEventDetail extends Omit<FormattedEvent, 'description' | 'attendeesCount'> {
  description: string | null;
  attendees: Array<{ email: string; responseStatus: string }>;
  recurrence: string[] | null;
  reminders: calendar_v3.Schema$Event['reminders'] | null;
}

export interface FormattedCalendar {
  id: string | null; summary: string | null; primary: boolean;
  timeZone: string | null; backgroundColor: string | null;
  accessRole: string | null;
}

export interface FormattedFreeBusy {
  calendars: Record<string, { busy: Array<{ start: string | null; end: string | null }> }>;
}

function extractTime(dt: calendar_v3.Schema$EventDateTime | undefined): string | null {
  if (!dt) return null;
  return dt.dateTime ?? dt.date ?? null;
}

function truncate(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  if (text.length <= max) return text;
  return text.slice(0, max) + '...';
}

export function formatEvent(event: calendar_v3.Schema$Event): FormattedEvent {
  return {
    id: event.id ?? null, summary: event.summary ?? null,
    start: extractTime(event.start), end: extractTime(event.end),
    location: event.location ?? null, description: truncate(event.description, 200),
    attendeesCount: event.attendees?.length ?? 0, status: event.status ?? null,
    hangoutLink: event.hangoutLink ?? null,
  };
}

export function formatEventDetail(event: calendar_v3.Schema$Event): FormattedEventDetail {
  return {
    id: event.id ?? null, summary: event.summary ?? null,
    start: extractTime(event.start), end: extractTime(event.end),
    location: event.location ?? null, description: event.description ?? null,
    attendees: (event.attendees ?? []).map((a) => ({
      email: a.email ?? '', responseStatus: a.responseStatus ?? 'needsAction',
    })),
    recurrence: event.recurrence ?? null, reminders: event.reminders ?? null,
    status: event.status ?? null, hangoutLink: event.hangoutLink ?? null,
  };
}

export function formatCalendar(cal: calendar_v3.Schema$CalendarListEntry): FormattedCalendar {
  return {
    id: cal.id ?? null, summary: cal.summary ?? null, primary: cal.primary ?? false,
    timeZone: cal.timeZone ?? null, backgroundColor: cal.backgroundColor ?? null,
    accessRole: cal.accessRole ?? null,
  };
}

export function buildPagination(nextPageToken?: string | null): {
  next_page_token: string | null;
  has_more: boolean;
} {
  return {
    next_page_token: nextPageToken ?? null,
    has_more: !!nextPageToken,
  };
}

export function formatFreeBusy(data: calendar_v3.Schema$FreeBusyResponse): FormattedFreeBusy {
  const calendars: FormattedFreeBusy['calendars'] = {};
  for (const [calId, calData] of Object.entries(data.calendars ?? {})) {
    calendars[calId] = {
      busy: (calData.busy ?? []).map((block) => ({ start: block.start ?? null, end: block.end ?? null })),
    };
  }
  return { calendars };
}

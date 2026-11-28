/** What approving a draft does. Each step is one the person starts by tapping Approve. */
import { Linking } from 'react-native';
import RNCalendarEvents from 'react-native-calendar-events';
import type { EmailDraft, EventDraft } from './draftsStore';

export function mailtoUrl(draft: EmailDraft): string {
  const params = [
    draft.cc.length ? `cc=${encodeURIComponent(draft.cc.join(','))}` : '',
    draft.subject ? `subject=${encodeURIComponent(draft.subject)}` : '',
    draft.body ? `body=${encodeURIComponent(draft.body)}` : '',
  ].filter(Boolean);
  const to = draft.to.map(encodeURIComponent).join(',');
  const query = params.length ? `?${params.join('&')}` : '';
  return `mailto:${to}${query}`;
}

/** Opens the mail app with the draft filled in. The person sends it from there. */
export async function openEmailDraft(draft: EmailDraft): Promise<void> {
  const url = mailtoUrl(draft);
  try {
    await Linking.openURL(url);
  } catch {
    throw new Error('No mail app could open the draft.');
  }
}

/** Adds the event to the default calendar. Returns the new event id. */
export async function addCalendarEvent(draft: EventDraft): Promise<string> {
  const permission = await RNCalendarEvents.requestPermissions(false);
  if (permission !== 'authorized') {
    throw new Error('Calendar access is off. Turn it on in the system settings to add events.');
  }
  return RNCalendarEvents.saveEvent(draft.title, {
    startDate: new Date(draft.start).toISOString(),
    endDate: new Date(draft.end).toISOString(),
    allDay: draft.allDay ?? false,
    ...(draft.location ? { location: draft.location } : {}),
    ...(draft.notes ? { notes: draft.notes, description: draft.notes } : {}),
  });
}

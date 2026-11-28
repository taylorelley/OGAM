/**
 * Draft-then-approve: the tools only save a draft and say it waits for the person; approving opens
 * the mail app or adds the calendar event; a refused calendar permission is reported, not hidden.
 */
jest.mock('../../../src/fork/toolAvailability', () => ({ forkToolsUsable: () => true }));
jest.mock('react-native-calendar-events', () => ({
  __esModule: true,
  default: { requestPermissions: jest.fn(async () => 'authorized'), saveEvent: jest.fn(async () => 'evt1') },
}));

import { Linking } from 'react-native';
import RNCalendarEvents from 'react-native-calendar-events';
import { useForkSettings } from '../../../src/fork/forkSettingsStore';
import { actionsExtension, draftFromCall, parseAddresses } from '../../../src/fork/actions/actionsExtension';
import { addCalendarEvent, mailtoUrl, openEmailDraft } from '../../../src/fork/actions/draftActions';
import { draftIdIn, useDrafts } from '../../../src/fork/actions/draftsStore';

beforeEach(() => {
  useDrafts.setState({ drafts: {} });
  useForkSettings.setState({ actionsEnabled: true });
});

it('reads addresses from names, lists and junk', () => {
  expect(parseAddresses('Sam <sam@x.io>, b@y.com; nope')).toEqual(['sam@x.io', 'b@y.com']);
  expect(parseAddresses(['a@b.co'])).toEqual(['a@b.co']);
});

it('drafting an email saves it as pending and sends nothing', async () => {
  const openURL = jest.spyOn(Linking, 'openURL');
  const res = await actionsExtension.execute({ name: 'draft_email', arguments: { to: 'a@b.co', subject: 'Hi', body: 'Hello' } });
  expect(res.error).toBeUndefined();
  expect(res.content).toMatch(/NOT been sent/);
  const draft = useDrafts.getState().drafts[draftIdIn(res.content)!];
  expect(draft).toMatchObject({ kind: 'email', to: ['a@b.co'], subject: 'Hi', status: 'pending' });
  expect(openURL).not.toHaveBeenCalled();
});

it('asks for a recipient instead of drafting to nobody', async () => {
  const res = await actionsExtension.execute({ name: 'draft_email', arguments: { to: 'Sam', subject: 'x', body: 'y' } });
  expect(res.error).toMatch(/recipient/);
  expect(Object.keys(useDrafts.getState().drafts)).toHaveLength(0);
});

it('an event without an end lasts an hour, and a bad start is refused', () => {
  const { draft } = draftFromCall({ name: 'draft_calendar_event', arguments: { title: 'Dentist', start: '2026-03-04T15:00:00+01:00' } });
  expect(draft).toMatchObject({ kind: 'event', start: '2026-03-04T14:00:00.000Z', end: '2026-03-04T15:00:00.000Z' });
  expect(draftFromCall({ name: 'draft_calendar_event', arguments: { title: 'x', start: 'tomorrow' } }).error).toMatch(/ISO 8601/);
});

it('approving an email opens a mailto link with everything encoded', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  const draft = { kind: 'email' as const, to: ['a@b.co'], cc: ['c@d.co'], subject: 'Q&A', body: 'Line 1\nLine 2' };
  expect(mailtoUrl(draft)).toBe('mailto:a%40b.co?cc=c%40d.co&subject=Q%26A&body=Line%201%0ALine%202');
  await openEmailDraft(draft);
  expect(openURL).toHaveBeenCalledWith(mailtoUrl(draft));
});

it('approving an event adds it to the calendar, and says so when access is off', async () => {
  const event = { kind: 'event' as const, title: 'Dentist', start: '2026-03-04T14:00:00.000Z', end: '2026-03-04T15:00:00.000Z', location: 'Leeds' };
  await expect(addCalendarEvent(event)).resolves.toBe('evt1');
  expect(RNCalendarEvents.saveEvent).toHaveBeenCalledWith('Dentist', expect.objectContaining({ startDate: event.start, location: 'Leeds' }));
  (RNCalendarEvents.requestPermissions as jest.Mock).mockResolvedValueOnce('denied');
  await expect(addCalendarEvent(event)).rejects.toThrow(/Calendar access is off/);
});

it('offers no tools while actions are off', () => {
  useForkSettings.setState({ actionsEnabled: false });
  expect(actionsExtension.getOpenAISchemas!()).toEqual([]);
  expect(actionsExtension.canHandle('draft_email')).toBe(false);
});

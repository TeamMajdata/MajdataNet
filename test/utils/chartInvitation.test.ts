import { afterEach, expect, it } from 'vitest';
import { captureInvitation, forgetTicket, invitationKey, ticketFor } from '@/utils/chartInvitation';

afterEach(() => {
  forgetTicket();
  history.replaceState(null, '', '/');
});

it.each(['transfer', 'coauthor'] as const)('binds a %s proof to its workflow, chart and event', workflow => {
  const chart = crypto.randomUUID();
  const event = crypto.randomUUID();
  const proof = crypto.randomUUID();
  const clean = `/${workflow}?chartId=${chart}&eventId=${event}`;
  history.replaceState(null, '', clean + '#ticket=' + proof);
  captureInvitation();

  expect(location.pathname + location.search + location.hash).toBe(clean);
  expect(ticketFor(workflow, chart, event)).toBe(proof);
  expect(ticketFor(workflow === 'transfer' ? 'coauthor' : 'transfer', chart, event)).toBeUndefined();
  expect(ticketFor(workflow, crypto.randomUUID(), event)).toBeUndefined();
  expect(ticketFor(workflow, chart, crypto.randomUUID())).toBeUndefined();
  forgetTicket();
  expect(ticketFor(workflow, chart, event)).toBeUndefined();
});

it('does not build requests or keep a fragment for an invalid invitation URL', () => {
  const chart = crypto.randomUUID();
  const event = 'invalid';
  history.replaceState(null, '', `/transfer?chartId=${chart}&eventId=${event}#ticket=invalid`);
  captureInvitation();
  expect(location.hash).toBe('');
  expect(invitationKey('transfer', chart, event)).toBeNull();
  expect(ticketFor('transfer', chart, event)).toBeUndefined();
});

it('leaves unrelated page anchors alone', () => {
  history.replaceState(null, '', '/song#comments');
  captureInvitation();
  expect(location.hash).toBe('#comments');
});

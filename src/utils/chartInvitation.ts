import { endpoints } from '@/config/api';
import { apiRequest, jsonRequest } from './apiClient';

type Workflow = 'coauthor' | 'transfer';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let mail: { workflow: Workflow; chart: string; event: string; ticket: string } | undefined;

/** Consume the fragment before React Router records the URL or opens the login modal. */
export function captureInvitation() {
  const workflow = location.pathname.slice(1);
  if ((workflow !== 'coauthor' && workflow !== 'transfer') || !location.hash) return;
  const params = new URLSearchParams(location.search);
  const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(history.state, '', location.pathname + location.search);
  const chart = params.get('chartId') ?? '';
  const event = params.get('eventId') ?? '';
  if (uuid.test(chart) && uuid.test(event) && ticket && ticket.length <= 2048) {
    mail = { workflow, chart, event, ticket };
  }
}

export function invitationKey(workflow: Workflow, chart: string, event: string) {
  if (!uuid.test(chart) || !uuid.test(event)) return null;
  return endpoints[workflow].item(chart, event);
}

export function ticketFor(workflow: Workflow, chart: string, event: string) {
  return mail?.workflow === workflow && mail.chart === chart && mail.event === event ? mail.ticket : undefined;
}

export function forgetTicket() {
  mail = undefined;
}

/** Mutating routes need the request token returned with the private list or preview. */
export function changeInvitation(url: string, csrfToken: string, body?: unknown, method: 'POST' | 'DELETE' = 'POST') {
  const options = jsonRequest(method, body);
  const headers = new Headers(options.headers);
  headers.set('RequestVerificationToken', csrfToken);
  return apiRequest(url, { ...options, headers });
}

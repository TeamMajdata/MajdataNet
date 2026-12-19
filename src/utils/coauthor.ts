import { mutate } from 'swr';
import { endpoints } from '@/config/api';
import type { UserBrief } from '@/types';
import { apiRequest, jsonRequest } from './apiClient';

export type Credit = {
  eventId: string;
  userId: string;
  status: 'Pending' | 'Accepted';
  user: UserBrief | null;
};

export interface CreditList {
  isUploader: boolean;
  maxCredits: number;
  csrfToken: string;
  entries: Credit[];
}

export interface Invitation {
  title: string;
  artist: string;
  designer: string;
  uploader: string;
  status: Credit['status'] | 'Cancelled';
  csrfToken: string;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let mail: { chart: string; event: string; ticket: string } | undefined;

/** Consume the fragment before React Router records the URL or opens the login modal. */
export function captureInvitation() {
  if (location.pathname !== '/coauthor' || !location.hash) return;
  const params = new URLSearchParams(location.search);
  const ticket = new URLSearchParams(location.hash.slice(1)).get('ticket');
  history.replaceState(history.state, '', location.pathname + location.search);
  const chart = params.get('chartId') ?? '';
  const event = params.get('eventId') ?? '';
  if (uuid.test(chart) && uuid.test(event) && ticket && ticket.length <= 2048) {
    mail = { chart, event, ticket };
  }
}

export function invitationKey(chart: string, event: string) {
  if (!uuid.test(chart) || !uuid.test(event)) return null;
  return endpoints.coauthor.item(chart, event);
}

export function ticketFor(chart: string, event: string) {
  return mail?.chart === chart && mail.event === event ? mail.ticket : undefined;
}

export function forgetTicket() {
  mail = undefined;
}

/** Mutating routes need the request token returned with the private list or preview. */
export function changeCredit(url: string, csrfToken: string, body?: unknown, method: 'POST' | 'DELETE' = 'POST') {
  const options = jsonRequest(method, body);
  const headers = new Headers(options.headers);
  headers.set('RequestVerificationToken', csrfToken);
  return apiRequest(url, { ...options, headers });
}

export function refreshCredit(chartId: string) {
  void mutate(endpoints.maichart.summary(chartId));
  void mutate(key => {
    if (Array.isArray(key)) return (key[0] === 'credits' && key[1] === chartId) || key[0] === 'author-all';
    return typeof key === 'string' && (key.includes('search=author%3A') || key.includes('/sum/chart/by-author/'));
  });
}

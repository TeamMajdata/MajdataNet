import { mutate } from 'swr';
import { endpoints } from '@/config/api';
import type { UserBrief } from '@/types';
export { changeInvitation as changeCredit } from './chartInvitation';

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
  status: Credit['status'];
  csrfToken: string;
}

export function refreshCredit(chartId: string) {
  void mutate(endpoints.maichart.summary(chartId));
  void mutate(key => {
    if (Array.isArray(key)) return (key[0] === 'credits' && key[1] === chartId) || key[0] === 'author-all';
    return typeof key === 'string' && (key.includes('search=author%3A') || key.includes('/sum/chart/by-author/'));
  });
}

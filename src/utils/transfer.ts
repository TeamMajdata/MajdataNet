import { mutate } from 'swr';
import type { UserBrief } from '@/types';
import { endpoints } from '@/config/api';
import { CODE_TOO_MANY_ELEMENTS } from '@/config/apiRetCode';
import { ApiError } from './apiClient';

export interface TransferOffer {
  recipientId: string;
  eventId: string;
  user: UserBrief | null;
  keepOriginalOwnerAsCoauthor: boolean;
}

export interface TransferManagement {
  pending: TransferOffer | null;
  csrfToken: string;
}

export interface TransferPreview {
  title: string;
  artist: string;
  designer: string;
  uploader: string;
  keepOriginalOwnerAsCoauthor: boolean;
  csrfToken: string;
}

export function creditLimitReached(error: unknown) {
  return error instanceof ApiError && error.code === CODE_TOO_MANY_ELEMENTS;
}

/** Ownership changes affect both private management and public authorship queries. */
export function refreshOwnership(chartId: string) {
  void mutate(endpoints.maichart.summary(chartId));
  void mutate(key => {
    if (Array.isArray(key)) return ((key[0] === 'credits' || key[0] === 'ownership') && key[1] === chartId) || key[0] === 'author-all';
    return typeof key === 'string' && (key.includes('/maichart/list?') || key.includes('/sum/chart/by-author/'));
  });
}

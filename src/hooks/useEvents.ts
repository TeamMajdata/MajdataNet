import useSWR from 'swr';
import { endpoints } from '@/config/api';
import type { Event } from '@/types/event';
import { apiFetcher } from '@/utils/apiClient';

const noEvents: Event[] = [];

export interface EventsState {
  events: Event[];
  isLoading: boolean;
}

/** 网站上的全部活动，来自 api/event；加载中或请求失败时返回空列表。 */
export function useEvents(): EventsState {
  const { data, error } = useSWR<Event[]>(endpoints.event.list, apiFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return { events: data ?? noEvents, isLoading: !data && !error };
}

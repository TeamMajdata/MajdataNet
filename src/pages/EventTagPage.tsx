/**
 * EventTagPage - 活动标签页面
 * 
 * 根据URL参数id显示特定活动的相关谱面
 */

import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { PageLayout, SongList, EventBanner } from '@/components';
import { apiPagesForView } from '@/components/song/songGrid';
import { endpoints } from '@/config/api';
import { getEventBySearchKeyword } from '@/utils/eventsData';
import { useEvents } from '@/hooks/useEvents';
import { type Event } from '@/types';
import { EventCategory } from '@/types/event';

/** 原创曲页的横幅：网站自带的静态图片，不经过 api/eventimage。 */
const originalBannerSrc = '/events/thumb/original.webp';

export default function EventTagPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const { events } = useEvents();

  // 获取URL中的id参数
  const eventId = searchParams.get('id');

  // 构造搜索关键词，格式为 tag:eventId（这是传给后端API的参数）
  const searchKeyword = eventId ? `tag:${eventId}` : '';

  // 特殊处理：Original 原创曲。它不是后端里的活动，横幅是网站自带的静态图片。
  const isOriginal = eventId === 'Original';
  const currentEvent: Event | null = eventId
    ? isOriginal
      ? {
        id: 'original',
        type: 'eventTag',
        asset: 'Original',
        imageKey: '',
        alt: 'Original Songs',
        title: t("eventTag/EventTagPage.OriginalSongs"),
        category: EventCategory.PrivateProject,
        createDate: new Date().toISOString().split('T')[0],
        endDate: '2099-12-31',
        description: t("eventTag/EventTagPage.OriginalSongsDesc"),
      }
      : getEventBySearchKeyword(events, eventId)
    : null;

  return (
    <PageLayout>
      <div className="mx-auto py-5 sm:py-8 w-full max-w-320 min-w-0">
        {/* 活动横幅：和页面同宽 */}
        {currentEvent && (
          <EventBanner event={currentEvent} imageSrc={isOriginal ? originalBannerSrc : undefined} containerClassName="mb-8 sm:mb-10" />
        )}

        {/* 活动相关谱面：横幅下面直接接谱面列表 */}
        {searchKeyword && (
          <section aria-label={t("eventTag/EventTagPage.RelatedCharts")}>
            <SongList
              url={apiPagesForView(0).map((apiPage) => endpoints.maichart.listSearchAndSort(searchKeyword, '', apiPage))}
              page={0}
              setMax={() => { }}
            />
          </section>
        )}
      </div>
    </PageLayout>
  );
}

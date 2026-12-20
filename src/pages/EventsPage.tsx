import { useTranslation } from 'react-i18next';
import { getEventHref } from '@/utils/eventLink';
import { eventThumbSrc, fallbackToOriginal } from '@/utils/eventImage';
/**
 * 活动页面
 * 使用 TailwindCSS 重现原样式
 */

import { useState, useMemo } from 'react';
import { LuCalendarRange } from 'react-icons/lu';
import { useNavigate } from 'react-router-dom';
import { useEventClock } from '@/hooks/useEventClock';
import { useEvents } from '@/hooks/useEvents';
import { PageLayout, EnhancedDescription, EventsFilter, TimelineModal } from '@/components';
import {
  getEventStatusClass,
  getEventStatusText,
  getEventsWithTimeAgo,
  getCategoryTranslation,
} from '@/utils/eventsData';
import { EventCategory } from '@/types';

export default function EventsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { events } = useEvents();
  useEventClock(events);
  const [selectedCategory, setSelectedCategory] = useState<EventCategory>(EventCategory.All);
  const [isTimelineModalOpen, setIsTimelineModalOpen] = useState(false);

  const allEvents = getEventsWithTimeAgo(events)
    .sort((a, b) => new Date(b.createDate).getTime() - new Date(a.createDate).getTime());

  const categories = useMemo(() => {
    return Object.values(EventCategory);
  }, []);

  const filteredEvents = useMemo(() => {
    return selectedCategory === EventCategory.All
      ? allEvents
      : allEvents.filter(event => event.category === selectedCategory);
  }, [allEvents, selectedCategory]);

  const handleCategoryChange = (category: EventCategory) => {
    setSelectedCategory(category);
  };

  // 处理时间轴点击
  const handleTimelineClick = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsTimelineModalOpen(true);
  };

  // 关闭时间轴弹窗
  const handleCloseTimelineModal = () => {
    setIsTimelineModalOpen(false);
  };

  // 卡片整体可点击；描述里还有外链，所以不能把卡片本身做成 <a>（<a> 不能嵌套）。
  // 站内目标走路由跳转，外部 URL 才整页跳转。
  const openEvent = (href: string) => {
    if (/^https?:\/\//i.test(href)) window.location.assign(href);
    else navigate(href);
  };

  return (
    <PageLayout className="pt-4 sm:pt-8 mt-(--content-top-spacing)">
      <div className="mx-auto my-0 w-full max-w-320 min-w-0">
        <header className="flex sm:flex-row flex-col justify-between sm:items-end gap-4 mb-5 sm:mb-6">
          <div className="min-w-0">
            <h1 className="m-0 font-semibold text-white! text-2xl! sm:text-3xl! text-left! tracking-tight">
              {t("shared/Navigation.Contest")}
            </h1>
            <p className="m-0 mt-1.5 text-white/55! text-sm sm:text-base">
              {t("chart-events/EventsPage.EventsPageSubtitle")}
            </p>
          </div>
          <button
            type="button"
            className="flex items-center gap-2 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 border border-white/10 hover:border-white/20 rounded-xl h-10 font-medium text-white/85 hover:text-white text-sm transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            onClick={handleTimelineClick}
            title={t("chart-events/EventsPage.ViewTimeline")}
          >
            <LuCalendarRange aria-hidden="true" className="w-4 h-4 text-blue-300" />
            {t("chart-events/EventsPage.Timeline")}
          </button>
        </header>

        <EventsFilter
          selectedCategory={selectedCategory}
          onCategoryChange={handleCategoryChange}
          categories={categories as EventCategory[]}
        />

        <div className="gap-4 sm:gap-6 grid grid-cols-1 lg:grid-cols-2 mt-5 sm:mt-6">
          {filteredEvents.map((event) => (
            <div
              key={event.id}
              role="link"
              tabIndex={0}
              aria-label={event.title}
              onClick={() => openEvent(getEventHref(event))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openEvent(getEventHref(event));
                }
              }}
              className="group relative bg-[rgb(20,20,25)]/90 shadow-[0_8px_24px_rgba(0,0,0,0.4)] border border-white/10 hover:border-white/30 rounded-xl sm:rounded-2xl h-auto aspect-video sm:aspect-1279/372 overflow-hidden transition-colors duration-300 cursor-pointer [content-visibility:auto] [contain-intrinsic-size:auto_240px]"
            >
              <div className="relative w-full h-full overflow-hidden">
                <img
                  className="block w-full h-full object-cover"
                  src={eventThumbSrc(event.src)}
                  onError={fallbackToOriginal(event.src)}
                  alt={event.alt}
                  loading="lazy"
                  decoding="async"
                />
                {/* 渐变和文字常驻显示，悬停时没有动画；文字在左下，所以左侧和底部压暗得更多，花哨的横幅上也读得清 */}
                <div className="absolute inset-0 flex flex-col justify-end bg-[linear-gradient(90deg,rgb(0_0_0/0.85),rgb(0_0_0/0.55)_45%,rgb(0_0_0/0.1)),linear-gradient(0deg,rgb(0_0_0/0.55),transparent_60%)] px-4 sm:px-6 py-3 sm:py-5">
                  <div className="text-left">
                    <h3 className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)] m-0 mb-1.5 sm:mb-3 font-bold text-white text-base sm:text-xl md:text-2xl leading-tight line-clamp-2">
                      {event.title}
                    </h3>
                    <EnhancedDescription
                      text={event.description}
                      className="hidden sm:block drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)] m-0 mb-4 text-white/90 text-sm md:text-base leading-relaxed"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-3 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] text-white/80 text-[0.7rem] sm:text-sm">
                      <span className="whitespace-nowrap">
                        {getCategoryTranslation(event.category)}
                      </span>
                      <span
                          className={`font-semibold text-[0.7rem] sm:text-sm px-1.5 sm:px-2 py-0.5 rounded-md inline-block sm:mr-2 ${getEventStatusClass(event) === 'status-upcoming'
                          ? 'text-amber-400 bg-amber-400/20 border border-amber-400/40 shadow-[0_0_8px_rgba(251,191,36,0.2)]'
                          : getEventStatusClass(event) === 'status-ongoing'
                            ? 'text-emerald-400 bg-emerald-400/20 border border-emerald-400/40 shadow-[0_0_8px_rgba(16,185,129,0.2)]'
                            : 'text-gray-400 bg-gray-400/20 border border-gray-400/40'
                          }`}
                      >
                        • {getEventStatusText(event)}
                      </span>
                      <span
                        className="whitespace-nowrap"
                        title={t("chart-events/EventsPage.EventCreatedAt", { date: event.createDateFormatted })}
                      >
                        • {event.timeAgo}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 时间轴弹窗 */}
      <TimelineModal
        isOpen={isTimelineModalOpen}
        onClose={handleCloseTimelineModal}
      />
    </PageLayout>
  );
}

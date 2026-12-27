import { defaultCover } from '@majdata/majview/skin';
import { proxyCdnUrl } from '@/config/cdn';
import type { OnlineChartInfo, ScoreDetails } from '@/types';
import { stripTmpTags } from './richTextUtils';

function mediaUrl(url?: string) {
  if (typeof url !== 'string' || !url.trim()) return undefined;
  // Vite 的开发服务和本地 HTTP 生产预览共用 /__cdn，线上 HTTPS 直接使用资源原址。
  return import.meta.env.DEV || location.protocol === 'http:' ? proxyCdnUrl(url) : url;
}

/** 同一难度可能出现在不同谱面上。只使用本次成绩对应的谱面和 levelHash。 */
export function resolveScoreChart(score: ScoreDetails, info?: OnlineChartInfo) {
  const chart = info?.metadata?.id === score.chartId && typeof info.metadata.title === 'string' ? info : undefined;
  const level = Array.isArray(chart?.levelHashes) && score.levelHash
    ? chart.levelHashes.indexOf(score.levelHash) : -1;
  const matched = level >= 0 && level < 7;
  const songPath = '/song?id=' + encodeURIComponent(score.chartId) + (matched ? '&level=' + level : '');
  const title = stripTmpTags(chart?.metadata.title ?? '');
  const resources = chart?.resources;
  const cover = mediaUrl(resources?.coverArt?.url) ?? mediaUrl(resources?.thumbnail?.url) ?? defaultCover();
  const chartUrl = mediaUrl(resources?.maidata?.url);
  const trackUrl = mediaUrl(resources?.track?.url);

  // 只有单次成绩带顶层 hasRecord。任何一项不匹配都不能退回自动演奏。
  const replay = score.hasRecord && chart && matched && chartUrl && trackUrl
    ? {
        playRecordId: score.id, level, title, artist: chart.metadata.artist,
        replayTapCounts: score.judge_style === 0 ? score.detail?.tap : undefined,
        chartUrl, trackUrl, videoUrl: mediaUrl(resources?.video?.url),
      }
    : null;
  return { chart, level, matched, songPath, title, cover, replay };
}

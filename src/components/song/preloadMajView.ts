/**
 * 谱面预览的预取。
 *
 * 打开谱面页时，`MajView` 要等 summary 回来才被渲染，然后才开始下载
 * PixiJS 代码块 → 谱面文本 → 皮肤图集，串起来就是一两秒的空白。
 * 这里在拿到歌曲 id 的当下就把这三样并行取上，和 summary / 侧栏请求重叠。
 *
 * 接口和路由时机由站点管理，皮肤预取和谱面缓存由播放器提供。
 */
import { loadChartText } from '@majdata/majview/chart-cache';
import { preloadSkin } from '@majdata/majview/skin';
import { endpoints } from '@/config/api';

export function preloadMajView(songId: string) {
  // PixiJS 代码块：import 本身有缓存，MajView 真正的 lazy 加载会直接命中
  void import('./MajView');
  void loadChartText(endpoints.maichart.prefix(songId) + '/chart').catch(() => {});
  void preloadSkin();
}

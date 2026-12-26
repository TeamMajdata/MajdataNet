import Player, { MajViewHost, type MajViewLabel, type MajViewProps, type SpeedMenuProps } from '@majdata/majview';
import { useTranslation } from 'react-i18next';
import SortMenu from '@/components/ui/SortMenu';
import { apiroot3 } from '@/config/api';
import { editorError, editorLog } from '@/utils/editorLog';

// 静态映射同时供 TypeScript 和站点的 i18n 检查使用。翻译切换不会重建播放器。
const messages = {
  ChartInvalid: 'song/MajView.ChartInvalid',
  CloseSettings: 'song/MajView.CloseSettings',
  EffectDetails: 'song/MajView.EffectDetails',
  Fullscreen: 'song/MajView.Fullscreen',
  LoadFailed: 'song/MajView.LoadFailed',
  Loading: 'song/MajView.Loading',
  LoadingTrack: 'song/MajView.LoadingTrack',
  Pause: 'song/MajView.Pause',
  Play: 'song/MajView.Play',
  Position: 'song/MajView.Position',
  Replay: 'song/MajView.Replay',
  ReplayFailed: 'song/MajView.ReplayFailed',
  ResetSettings: 'song/MajView.ResetSettings',
  Restart: 'song/MajView.Restart',
  SettingAnswer: 'song/MajView.SettingAnswer',
  SettingBGCover: 'song/MajView.SettingBGCover',
  SettingBGM: 'song/MajView.SettingBGM',
  SettingBreak: 'song/MajView.SettingBreak',
  SettingCombo: 'song/MajView.SettingCombo',
  SettingCounter: 'song/MajView.SettingCounter',
  SettingDisableGestures: 'song/MajView.SettingDisableGestures',
  SettingEX: 'song/MajView.SettingEX',
  SettingEffects: 'song/MajView.SettingEffects',
  SettingFirstOffset: 'song/MajView.SettingFirstOffset',
  SettingHanabi: 'song/MajView.SettingHanabi',
  SettingJudge: 'song/MajView.SettingJudge',
  SettingMaster: 'song/MajView.SettingMaster',
  SettingNoteSpeed: 'song/MajView.SettingNoteSpeed',
  SettingOffset: 'song/MajView.SettingOffset',
  SettingPerf: 'song/MajView.SettingPerf',
  SettingSlide: 'song/MajView.SettingSlide',
  SettingSlideClassic: 'song/MajView.SettingSlideClassic',
  SettingTouch: 'song/MajView.SettingTouch',
  SettingTouchSpeed: 'song/MajView.SettingTouchSpeed',
  Settings: 'song/MajView.Settings',
  Speed: 'song/MajView.Speed',
  TrackFailed: 'song/MajView.TrackFailed',
  Volume: 'song/MajView.Volume',
  ZoomIn: 'song/MajView.ZoomIn',
  ZoomOut: 'song/MajView.ZoomOut',
} as const satisfies Record<MajViewLabel, string>;

function SpeedMenu(props: SpeedMenuProps) {
  return <SortMenu {...props} compact icon={null} placement="up" />;
}

export default function MajView({ replayApiBase = apiroot3, ...props }: MajViewProps) {
  const { t } = useTranslation();
  return (
    <MajViewHost.Provider value={{
      translate: (key) => t(messages[key]),
      SpeedMenu,
      log: editorLog,
      error: editorError,
    }}>
      <Player {...props} replayApiBase={replayApiBase} />
    </MajViewHost.Provider>
  );
}

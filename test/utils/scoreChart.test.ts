import { describe, expect, it } from 'vitest';
import { defaultCover } from '@majdata/majview/skin';
import type { OnlineChartInfo, PlayScoreDetails, ScoreDetails } from '@/types';
import { resolveScoreChart } from '@/utils/scoreChart';

const play: PlayScoreDetails = {
  id: '1'.repeat(24), playerId: '2'.repeat(24), chartId: '19392b6b-a5d4-4b3c-9820-2608c9d23051',
  acc: { dx: 98.4, classic: 98.6 }, dxScore: 2063, comboState: 1,
  levelHash: 'a'.repeat(64), timestamp: '2026-12-10T00:00:00Z', hasRecord: true,
};
const file = (url: string) => ({ url, length: 10, md5: '', sha256: '' });
const info: OnlineChartInfo = {
  metadata: {
    id: play.chartId, title: '<color=red>Lights</color>', artist: 'Artist', designer: 'Alice',
    levels: ['4', '', '', '', '13', '', ''], description: '', tags: [], publicTags: [], uploader: 'Alice',
    uploaderID: '3'.repeat(24), timestamp: play.timestamp, hash: 'chart',
  },
  resources: {
    coverArt: null, thumbnail: file('/image'),
    maidata: file('https://cdn.majdata.net/chart.txt?cache=abc'), track: file('/track'),
    video: file('https://cdn.majdata.net/video.mp4'),
  },
  levelHashes: [play.levelHash, null, null, null, 'b'.repeat(64), null, null],
};

describe('resolveScoreChart', () => {
  it('accepts level zero and routes direct Majdata CDN files through the development proxy', () => {
    const { songPath, cover, replay } = resolveScoreChart(play, info);
    expect(songPath).toBe('/song?id=' + play.chartId + '&level=0');
    expect(cover).toBe('/image');
    expect(replay).toEqual({
      playRecordId: play.id, level: 0, title: 'Lights', artist: 'Artist',
      chartUrl: '/__cdn/chart.txt?cache=abc', trackUrl: '/track', videoUrl: '/__cdn/video.mp4',
    });
  });

  it('keeps the original non-CDN URL and allows a missing cover and video', () => {
    const track = file('https://media.example.com/track.mp3');
    const resources = { ...info.resources, thumbnail: null, video: null, track };
    const { cover, replay } = resolveScoreChart(play, { ...info, resources });
    expect(cover).toBe(defaultCover());
    expect(replay?.videoUrl).toBeUndefined();
    expect(replay?.trackUrl).toBe(track.url);
  });

  it('passes only the original play’s default-style Tap counts for clock reconstruction', () => {
    const detail = { tap: { perfect: 4 }, hold: {}, break: {}, slide: {}, touch: {} };
    const replay = resolveScoreChart({ ...play, detail, judge_style: 0 }, info).replay;
    expect(replay?.replayTapCounts).toBe(detail.tap);
    expect(replay).not.toHaveProperty('acc');
    expect(replay).not.toHaveProperty('dxScore');
    for (const judge_style of [undefined, null, 1, 2, 3]) {
      expect(resolveScoreChart({ ...play, detail, judge_style }, info).replay?.replayTapCounts).toBeUndefined();
    }
  });

  it('never builds a replay from an aggregate ID or a play without input', () => {
    const best: ScoreDetails = {
      ...play, id: '3'.repeat(24), hasRecord: undefined,
      modifications: [{ play_record_id: play.id, type: 31, hasRecord: true }],
    };
    expect(resolveScoreChart(best, info).replay).toBeNull();
    expect(resolveScoreChart({ ...play, hasRecord: false }, info).replay).toBeNull();
  });

  it('does not guess a level if the chart changed or a required resource is absent', () => {
    const other = { ...info.metadata, id: '00000000-0000-4000-8000-000000000001' };
    expect(resolveScoreChart(play).replay).toBeNull();
    expect(resolveScoreChart(play, { ...info, metadata: other }).replay).toBeNull();
    expect(resolveScoreChart(play, { ...info, levelHashes: [] }).matched).toBe(false);
    expect(resolveScoreChart(play, { ...info, levelHashes: [null, 'b'.repeat(64)] }).replay).toBeNull();
    for (const field of ['track', 'maidata']) {
      const resources = { ...info.resources, [field]: null };
      expect(resolveScoreChart(play, { ...info, resources }).replay).toBeNull();
    }
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScoreModificationType as Flag, type ScoreDetails } from '@/types/score';
import { fetchScoreDetails, isScoreId } from '@/utils/scoreLookup';

const bestId = 'abcdef0123456789abcdef01';
const playId = '123456789abcdef012345678';
const details = {
  id: bestId,
  playerId: '23456789abcdef0123456789',
  levelHash: '0123456789abcdef'.repeat(4),
  chartId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
  acc: { dx: 100.5, classic: 102.1 },
  dxScore: 1234,
  comboState: 1,
  timestamp: '2026-01-01T12:34:56Z',
  userAgent: null,
};
const modification = { play_record_id: playId, type: 31, hasRecord: true };

afterEach(() => vi.unstubAllGlobals());

describe('fetchScoreDetails', () => {
  it('reads the ordered modifications without downloading any replays', async () => {
    const best: ScoreDetails = {
      ...details,
      modifications: [modification, { play_record_id: 'f'.repeat(24), type: 5, hasRecord: false }],
    };
    const fetch = vi.fn().mockResolvedValue(Response.json(best));
    vi.stubGlobal('fetch', fetch);
    const signal = new AbortController().signal;
    const score = await fetchScoreDetails(bestId.toUpperCase(), signal);
    expect(score).toEqual(best);
    expect(score.modifications?.map(change => change.type)).toEqual([
      Flag.Initial | Flag.DXAccuracy | Flag.ClassicAccuracy | Flag.DXScore | Flag.ComboState,
      Flag.DXAccuracy | Flag.DXScore,
    ]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(`/api3/api/maiscore/by-id/${bestId.toUpperCase()}`, {
      credentials: 'include', signal,
    });
  });

  it('accepts an empty modification history for a migrated best score', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...details, modifications: [] })));
    expect((await fetchScoreDetails(bestId)).modifications).toEqual([]);
  });

  it.each([true, false])('identifies individual plays by id and hasRecord=%s', async hasRecord => {
    const play: ScoreDetails = { ...details, id: playId, hasRecord };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(play)));
    expect(await fetchScoreDetails(playId)).toEqual(play);
  });

  it('rejects malformed score IDs before any request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect([null, 1, '', 'g'.repeat(24), bestId + '/', playId.slice(1)].some(isScoreId)).toBe(false);
    await expect(fetchScoreDetails('not-an-id')).rejects.toMatchObject({ status: 400 });
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['proxy HTML', '<html>index</html>'],
    ['unrelated score', { ...details, id: playId, hasRecord: true }],
    ['missing score kind', details],
    ['ambiguous score kind', { ...details, modifications: [], hasRecord: true }],
    ['invalid replay flag', { ...details, hasRecord: 'false' }],
    ['missing source play ID', { ...details, modifications: [{ type: 1, hasRecord: true }] }],
    ['unusable history', { ...details, modifications: [{ ...modification, play_record_id: null }] }],
    ['missing metrics', { ...details, acc: {}, hasRecord: false }],
  ])('rejects a successful response containing %s', async (_, payload) => {
    const response = typeof payload === 'string' ? new Response(payload) : Response.json(payload);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(fetchScoreDetails(bestId)).rejects.toThrow(TypeError);
  });

  it('preserves the backend status and code for a missing score', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ code: 40400, message: 'No such score' }, { status: 404 })));
    await expect(fetchScoreDetails(playId)).rejects.toMatchObject({ status: 404, code: 40400 });
  });

  it('discards a response received after cancellation', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...details, modifications: [] })));
    const request = fetchScoreDetails(bestId, controller.signal);
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});

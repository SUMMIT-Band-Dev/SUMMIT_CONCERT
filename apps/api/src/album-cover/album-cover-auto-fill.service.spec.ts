import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AlbumCoverAutoFillService } from './album-cover-auto-fill.service.js';
import {
  ItunesTimeoutError,
  ItunesUpstreamError,
  type ItunesClient,
  type ItunesTrack,
} from './itunes.client.js';
import { OutboundRateLimiter } from './outbound-rate-limiter.js';

const ART = (id: string) =>
  `https://is1-ssl.mzstatic.com/image/thumb/${id}/100x100bb.jpg`;
const track = (
  trackName: string,
  artistName: string,
  id: string,
): ItunesTrack => ({
  trackName,
  artistName,
  collectionName: `${trackName} - Single`,
  artworkUrl100: ART(id),
});
const cover = (id: string) =>
  `https://is1-ssl.mzstatic.com/image/thumb/${id}/600x600bb.jpg`;

interface SongRow {
  id: bigint;
  title: string;
  singer: string | null;
  albumCoverUrl: string | null;
}

function setup(
  songs: SongRow[],
  search: ItunesClient['search'],
  limiter = new OutboundRateLimiter(100),
) {
  const prisma = {
    setlist: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: bigint } }) =>
          songs.find((song) => song.id === where.id) ?? null,
      ),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const itunes = { search: vi.fn(search) } as unknown as ItunesClient & {
    search: ReturnType<typeof vi.fn>;
  };
  const service = new AlbumCoverAutoFillService(
    prisma as unknown as PrismaService,
    itunes,
    limiter,
  );
  return { service, prisma, itunes };
}

const song = (
  id: number,
  title: string,
  singer: string | null = 'Day6',
  albumCoverUrl: string | null = null,
): SongRow => ({
  id: BigInt(id),
  title,
  singer,
  albumCoverUrl,
});

describe('AlbumCoverAutoFillService', () => {
  it('제목·가수가 맞는 후보를 비어 있는 커버에 채우고 matched로 알린다', async () => {
    const { service, prisma, itunes } = setup([song(1, 'Happy')], async () => [
      track('Other', 'Other', 'a'),
      track('Happy', 'DAY6', 'b'),
    ]);

    const result = await service.autoFill(['1']);

    expect(itunes.search).toHaveBeenCalledExactlyOnceWith('Happy Day6');
    expect(prisma.setlist.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: 1n, OR: [{ albumCoverUrl: null }, { albumCoverUrl: '' }] },
      data: { albumCoverUrl: cover('b') },
    });
    expect(result).toEqual({
      items: [
        {
          songId: '1',
          status: 'filled',
          albumCoverUrl: cover('b'),
          trackName: 'Happy',
          artistName: 'DAY6',
          collectionName: 'Happy - Single',
          matched: true,
          message: null,
        },
      ],
      stopped: null,
      retryAfterSeconds: null,
    });
  });

  it('맞는 후보가 없으면 1위를 채우되 matched=false(확인 필요)로 알린다', async () => {
    const { service } = setup([song(2, '빨간 피터', '한로로')], async () => [
      track('Red Peter', 'HANRORO', 'x'),
    ]);

    const [item] = (await service.autoFill(['2'])).items;

    expect(item).toMatchObject({
      status: 'filled',
      albumCoverUrl: cover('x'),
      matched: false,
      trackName: 'Red Peter',
    });
  });

  it('이미 커버가 있는 곡·없는 곡은 건너뛰고 iTunes를 부르지 않는다', async () => {
    const { service, prisma, itunes } = setup(
      [
        song(
          3,
          'Happy',
          'Day6',
          'https://is1-ssl.mzstatic.com/image/thumb/old/600x600bb.jpg',
        ),
      ],
      async () => [],
    );

    const result = await service.autoFill(['3', '99']);

    expect(
      result.items.map((item) => [item.songId, item.status, item.message]),
    ).toEqual([
      ['3', 'skipped', '이미 앨범 커버가 있는 곡입니다.'],
      ['99', 'skipped', '곡을 찾을 수 없습니다.'],
    ]);
    expect(itunes.search).not.toHaveBeenCalled();
    expect(prisma.setlist.updateMany).not.toHaveBeenCalled();
  });

  it('검색 결과가 없으면 no_result로 두고 저장하지 않는다', async () => {
    const { service, prisma } = setup([song(4, 'Happy')], async () => []);

    const [item] = (await service.autoFill(['4'])).items;

    expect(item).toMatchObject({ status: 'no_result', albumCoverUrl: null });
    expect(prisma.setlist.updateMany).not.toHaveBeenCalled();
  });

  it('검색하는 사이 다른 곳에서 채워졌으면(저장 0건) 건너뛴다', async () => {
    const { service, prisma } = setup([song(5, 'Happy')], async () => [
      track('Happy', 'DAY6', 'b'),
    ]);
    prisma.setlist.updateMany.mockResolvedValueOnce({ count: 0 });

    const [item] = (await service.autoFill(['5'])).items;

    expect(item).toMatchObject({ status: 'skipped', albumCoverUrl: null });
  });

  it('한 곡의 검색 실패는 그 곡만 error로 두고 다음 곡을 계속 처리한다', async () => {
    let calls = 0;
    const { service } = setup(
      [song(6, 'Happy'), song(7, 'Sweet Chaos')],
      async () => {
        calls += 1;
        if (calls === 1) throw new ItunesTimeoutError('timeout');
        return [track('Sweet Chaos', 'DAY6', 'c')];
      },
    );

    const result = await service.autoFill(['6', '7']);

    expect(result.items.map((item) => item.status)).toEqual([
      'error',
      'filled',
    ]);
    expect(result.items[0].message).toContain('지연');
    expect(result.stopped).toBeNull();
  });

  it('업스트림의 일반 오류도 그 곡만 error다', async () => {
    const { service } = setup([song(8, 'Happy')], async () => {
      throw new ItunesUpstreamError('boom', 500);
    });
    const [item] = (await service.autoFill(['8'])).items;
    expect(item).toMatchObject({ status: 'error' });
    expect(item.message).toContain('앨범 검색 서비스');
  });

  it('호출 상한에 걸리면 그때까지의 결과와 기다릴 시간을 돌려주고 남은 곡은 처리하지 않는다', async () => {
    const now = 1_000_000;
    const limiter = new OutboundRateLimiter(1, 60_000, () => now);
    const { service, itunes } = setup(
      [song(9, 'Happy'), song(10, 'Sweet Chaos'), song(11, 'Zombie')],
      async () => [track('Happy', 'DAY6', 'a')],
      limiter,
    );

    const result = await service.autoFill(['9', '10', '11']);

    expect(result.items.map((item) => item.songId)).toEqual(['9']);
    expect(result).toMatchObject({
      stopped: 'rate_limit',
      retryAfterSeconds: 60,
    });
    expect(itunes.search).toHaveBeenCalledTimes(1);
  });

  it('건너뛰는 곡은 호출 예산을 쓰지 않는다', async () => {
    const limiter = new OutboundRateLimiter(1, 60_000, () => 0);
    const { service } = setup(
      [
        song(
          12,
          'A',
          'Day6',
          'https://is1-ssl.mzstatic.com/image/thumb/old/600x600bb.jpg',
        ),
        song(13, 'Happy'),
      ],
      async () => [track('Happy', 'DAY6', 'a')],
      limiter,
    );

    const result = await service.autoFill(['12', '13']);

    expect(result.items.map((item) => item.status)).toEqual([
      'skipped',
      'filled',
    ]);
    expect(result.stopped).toBeNull();
  });

  it('iTunes가 직접 403·429로 거절하면 상한 초과와 같이 멈추고 기다릴 시간을 알린다', async () => {
    for (const status of [403, 429]) {
      const { service } = setup(
        [song(14, 'Happy'), song(15, 'Zombie')],
        async () => {
          throw new ItunesUpstreamError('blocked', status);
        },
      );
      const result = await service.autoFill(['14', '15']);
      expect(result).toMatchObject({
        items: [],
        stopped: 'rate_limit',
        retryAfterSeconds: 60,
      });
    }
  });

  it('곡 id 형식이 올바르지 않으면 아무것도 하지 않고 400이다', async () => {
    const { service, itunes } = setup([], async () => []);
    await expect(service.autoFill(['abc'])).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.autoFill(['1', '-2'])).rejects.toMatchObject({
      status: 400,
    });
    expect(itunes.search).not.toHaveBeenCalled();
  });
});

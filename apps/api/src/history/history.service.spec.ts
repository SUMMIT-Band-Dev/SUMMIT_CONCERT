import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RevalidationService } from '../revalidation/revalidation.service.js';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YoutubeTimeoutError,
  YoutubeUpstreamError,
} from '../youtube/youtube-search.client.js';
import { HistoryService } from './history.service.js';
import type {
  PlaylistSnapshot,
  YoutubePlaylistClient,
} from './youtube-playlist.client.js';

const ID = 'PLabcdefghij1234567890';
const OTHER_ID = 'PLzyxwvutsrq0987654321';
const now = new Date('2026-12-02T00:00:00Z');

function snapshot(overrides: Partial<PlaylistSnapshot> = {}): PlaylistSnapshot {
  return {
    playlistId: ID,
    title: '2026 여름 정기공연',
    thumbnailUrl: 'https://i.ytimg.com/vi/a/maxresdefault.jpg',
    truncated: false,
    videos: [
      {
        videoId: 'aaa',
        title: '첫 영상',
        channelTitle: '써밋',
        thumbnailUrl: 'https://i.ytimg.com/vi/aaa/mqdefault.jpg',
        durationSeconds: 185,
      },
      {
        videoId: 'bbb',
        title: '둘째 영상',
        channelTitle: null,
        thumbnailUrl: null,
        durationSeconds: null,
      },
    ],
    ...overrides,
  };
}

function playlistRow(id = 1n, youtubePlaylistId = ID, sortOrder = 0) {
  return {
    id,
    youtubePlaylistId,
    title: '저장된 제목',
    thumbnailUrl: 'https://i.ytimg.com/vi/old/hqdefault.jpg',
    sortOrder,
    syncedAt: now,
    updatedAt: now,
  };
}

function videoRows(playlistId = 1n) {
  return [
    {
      id: 10n,
      playlistId,
      youtubeVideoId: 'aaa',
      title: '첫 영상',
      channelTitle: '써밋',
      thumbnailUrl: null,
      durationSeconds: 185,
      position: 0,
    },
  ];
}

function setup(
  client: YoutubePlaylistClient | null = { fetchPlaylist: vi.fn() },
) {
  const prisma = {
    historyPlaylist: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      findUniqueOrThrow: vi.fn(),
      aggregate: vi.fn().mockResolvedValue({ _min: { sortOrder: null } }),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    historyVideo: {
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
    fn(prisma),
  );
  const revalidate = vi.fn().mockResolvedValue(true);
  const service = new HistoryService(
    prisma as unknown as PrismaService,
    client,
    { revalidate } as unknown as RevalidationService,
  );
  return { service, prisma, revalidate, client };
}

const url = `https://www.youtube.com/playlist?list=${ID}`;

describe('HistoryService — 조회', () => {
  it('목록은 정렬 순서대로, 영상 개수만 담고 영상 본문은 null이다', async () => {
    const { service, prisma } = setup();
    prisma.historyPlaylist.findMany.mockResolvedValue([
      { ...playlistRow(2n), _count: { videos: 7 } },
    ]);

    const [item] = await service.list();

    expect(prisma.historyPlaylist.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      }),
    );
    expect(item).toMatchObject({
      id: '2',
      youtubeUrl: url,
      videoCount: 7,
      videos: null,
      notice: null,
    });
  });

  it('상세는 영상을 순서대로 담고, 없으면 404다', async () => {
    const { service, prisma } = setup();
    prisma.historyPlaylist.findUnique.mockResolvedValueOnce({
      ...playlistRow(),
      videos: videoRows(),
    });
    const found = await service.findOne(1n);
    expect(found.videoCount).toBe(1);
    expect(found.videos?.[0]).toMatchObject({
      id: '10',
      youtubeVideoId: 'aaa',
      position: 0,
    });

    await expect(service.findOne(9n)).rejects.toMatchObject({ status: 404 });
  });
});

describe('HistoryService — 등록', () => {
  it('유튜브에서 읽어 맨 앞 순서로 저장하고 공개 사이트 캐시를 비운다', async () => {
    const client = { fetchPlaylist: vi.fn().mockResolvedValue(snapshot()) };
    const { service, prisma, revalidate } = setup(client);
    prisma.historyPlaylist.aggregate.mockResolvedValue({
      _min: { sortOrder: 3 },
    });
    prisma.historyPlaylist.create.mockImplementation(async ({ data }) => ({
      ...playlistRow(5n, data.youtubePlaylistId, data.sortOrder),
      title: data.title,
      videos: videoRows(5n),
    }));

    const result = await service.create({ url: `${url}&si=abc` });

    expect(client.fetchPlaylist).toHaveBeenCalledExactlyOnceWith(ID);
    const data = prisma.historyPlaylist.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      youtubePlaylistId: ID,
      title: '2026 여름 정기공연',
      sortOrder: 2,
    });
    expect(data.videos.create).toEqual([
      expect.objectContaining({ youtubeVideoId: 'aaa', position: 0 }),
      expect.objectContaining({
        youtubeVideoId: 'bbb',
        position: 1,
        channelTitle: null,
      }),
    ]);
    expect(revalidate).toHaveBeenCalledExactlyOnceWith(['history']);
    expect(result.revalidated).toBe(true);
    expect(result.data).toMatchObject({
      id: '5',
      youtubeUrl: url,
      notice: null,
    });
  });

  it('첫 재생목록은 순서 -1, 영상이 상한을 넘었으면 안내 문구를 붙인다', async () => {
    const client = {
      fetchPlaylist: vi.fn().mockResolvedValue(snapshot({ truncated: true })),
    };
    const { service, prisma } = setup(client);
    prisma.historyPlaylist.create.mockImplementation(async ({ data }) => ({
      ...playlistRow(1n, data.youtubePlaylistId, data.sortOrder),
      videos: videoRows(),
    }));

    const result = await service.create({ url });

    expect(prisma.historyPlaylist.create.mock.calls[0][0].data.sortOrder).toBe(
      -1,
    );
    expect(result.data.notice).toContain('200개');
  });

  it('재생목록 링크가 아니면 유튜브를 부르지 않고 400이다', async () => {
    const client = { fetchPlaylist: vi.fn() };
    const { service } = setup(client);
    for (const bad of [
      'https://example.com/?list=' + ID,
      'hello',
      'https://www.youtube.com/watch?v=abc',
    ]) {
      await expect(service.create({ url: bad })).rejects.toMatchObject({
        status: 400,
      });
    }
    expect(client.fetchPlaylist).not.toHaveBeenCalled();
  });

  it('이미 등록된 재생목록은 유튜브를 부르지 않고 409다', async () => {
    const client = { fetchPlaylist: vi.fn() };
    const { service, prisma } = setup(client);
    prisma.historyPlaylist.findUnique.mockResolvedValueOnce({ id: 1n });

    await expect(service.create({ url })).rejects.toMatchObject({
      status: 409,
    });
    expect(client.fetchPlaylist).not.toHaveBeenCalled();
  });

  it('동시에 같은 링크를 등록해 유니크 제약에 걸리면 409다', async () => {
    const client = { fetchPlaylist: vi.fn().mockResolvedValue(snapshot()) };
    const { service, prisma } = setup(client);
    prisma.historyPlaylist.create.mockRejectedValue(
      Object.assign(new Error('dup'), { code: 'P2002' }),
    );

    await expect(service.create({ url })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('유튜브에 없거나 영상이 하나도 없으면 저장하지 않고 400이다', async () => {
    for (const value of [null, snapshot({ videos: [] })]) {
      const client = { fetchPlaylist: vi.fn().mockResolvedValue(value) };
      const { service, prisma } = setup(client);
      await expect(service.create({ url })).rejects.toMatchObject({
        status: 400,
      });
      expect(prisma.historyPlaylist.create).not.toHaveBeenCalled();
    }
  });

  it.each([
    [new YoutubeQuotaExceededError('q'), 503, '한도'],
    [new YoutubeApiKeyError('k'), 503, '키'],
    [new YoutubeTimeoutError('t'), 504, '늦어'],
    [new YoutubeUpstreamError('u'), 502, '불러오지 못했습니다'],
    [new Error('알 수 없음'), 502, '불러오지 못했습니다'],
  ])(
    '유튜브 오류(%o)는 조치할 수 있는 메시지로 바꾸고 저장하지 않는다',
    async (error, status, word) => {
      const client = { fetchPlaylist: vi.fn().mockRejectedValue(error) };
      const { service, prisma, revalidate } = setup(client);

      await expect(service.create({ url })).rejects.toMatchObject({
        status,
        message: expect.stringContaining(word),
      });
      expect(prisma.historyPlaylist.create).not.toHaveBeenCalled();
      expect(revalidate).not.toHaveBeenCalled();
    },
  );

  it('API 키가 없으면 503으로 이유를 알려 준다', async () => {
    const { service } = setup(null);
    await expect(service.create({ url })).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('YOUTUBE_BATCH_API_KEY'),
    });
  });
});

describe('HistoryService — 수정', () => {
  function withCurrent(client?: YoutubePlaylistClient) {
    const ctx = setup(client);
    ctx.prisma.historyPlaylist.findUnique.mockImplementation(
      async ({ where }) => (where.id === 1n ? playlistRow(1n, ID) : null),
    );
    ctx.prisma.historyPlaylist.update.mockImplementation(async ({ data }) => ({
      ...playlistRow(),
      ...data,
    }));
    ctx.prisma.historyPlaylist.findUniqueOrThrow.mockImplementation(
      async () => ({
        ...playlistRow(),
        videos: videoRows(),
      }),
    );
    return ctx;
  }

  it('제목만 바꾸면 유튜브를 부르지 않고 영상도 건드리지 않는다', async () => {
    const client = { fetchPlaylist: vi.fn() };
    const { service, prisma, revalidate } = withCurrent(client);

    await service.update(1n, { title: '새 이름' });

    expect(client.fetchPlaylist).not.toHaveBeenCalled();
    expect(prisma.historyPlaylist.update).toHaveBeenCalledWith({
      where: { id: 1n },
      data: { title: '새 이름' },
    });
    expect(prisma.historyVideo.deleteMany).not.toHaveBeenCalled();
    expect(revalidate).toHaveBeenCalledExactlyOnceWith(['history']);
  });

  it('같은 재생목록 링크를 다시 넣으면 아무것도 읽지 않는다', async () => {
    const client = { fetchPlaylist: vi.fn() };
    const { service, prisma } = withCurrent(client);

    await service.update(1n, { url: `${url}&si=other` });

    expect(client.fetchPlaylist).not.toHaveBeenCalled();
    expect(prisma.historyVideo.deleteMany).not.toHaveBeenCalled();
  });

  it('다른 재생목록으로 링크를 바꾸면 영상을 통째로 바꾸되 제목은 유지한다', async () => {
    const client = {
      fetchPlaylist: vi
        .fn()
        .mockResolvedValue(
          snapshot({ playlistId: OTHER_ID, title: '유튜브 쪽 새 제목' }),
        ),
    };
    const { service, prisma } = withCurrent(client);

    await service.update(1n, {
      url: `https://www.youtube.com/playlist?list=${OTHER_ID}`,
    });

    expect(client.fetchPlaylist).toHaveBeenCalledExactlyOnceWith(OTHER_ID);
    const data = prisma.historyPlaylist.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ youtubePlaylistId: OTHER_ID });
    expect(data).not.toHaveProperty('title');
    expect(prisma.historyVideo.deleteMany).toHaveBeenCalledWith({
      where: { playlistId: 1n },
    });
    expect(prisma.historyVideo.createMany.mock.calls[0][0].data).toEqual([
      expect.objectContaining({
        playlistId: 1n,
        youtubeVideoId: 'aaa',
        position: 0,
      }),
      expect.objectContaining({
        playlistId: 1n,
        youtubeVideoId: 'bbb',
        position: 1,
      }),
    ]);
  });

  it('다른 재생목록이 이미 쓰는 링크로 바꾸면 409이고 유튜브를 부르지 않는다', async () => {
    const client = { fetchPlaylist: vi.fn() };
    const { service, prisma } = withCurrent(client);
    prisma.historyPlaylist.findUnique.mockImplementation(async ({ where }) =>
      where.id === 1n ? playlistRow(1n, ID) : { id: 2n },
    );

    await expect(
      service.update(1n, {
        url: `https://www.youtube.com/playlist?list=${OTHER_ID}`,
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(client.fetchPlaylist).not.toHaveBeenCalled();
  });

  it('유튜브 읽기가 실패하면 기존 영상은 그대로다', async () => {
    const client = {
      fetchPlaylist: vi.fn().mockRejectedValue(new YoutubeTimeoutError('t')),
    };
    const { service, prisma } = withCurrent(client);

    await expect(
      service.update(1n, {
        url: `https://www.youtube.com/playlist?list=${OTHER_ID}`,
      }),
    ).rejects.toMatchObject({ status: 504 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.historyVideo.deleteMany).not.toHaveBeenCalled();
  });

  it('없는 재생목록·빈 요청·잘못된 링크를 거절한다', async () => {
    const { service } = withCurrent();
    await expect(service.update(9n, { title: 'x' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.update(1n, {})).rejects.toMatchObject({ status: 400 });
    await expect(
      service.update(1n, { url: 'https://example.com' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('HistoryService — 다시 불러오기·삭제·순서', () => {
  it('다시 불러오기는 영상과 썸네일을 갱신하고 제목은 건드리지 않는다', async () => {
    const client = { fetchPlaylist: vi.fn().mockResolvedValue(snapshot()) };
    const { service, prisma } = setup(client);
    prisma.historyPlaylist.findUnique.mockResolvedValue(playlistRow(1n, ID));
    prisma.historyPlaylist.update.mockResolvedValue(playlistRow());
    prisma.historyPlaylist.findUniqueOrThrow.mockResolvedValue({
      ...playlistRow(),
      videos: videoRows(),
    });

    await service.refresh(1n);

    expect(client.fetchPlaylist).toHaveBeenCalledExactlyOnceWith(ID);
    const data = prisma.historyPlaylist.update.mock.calls[0][0].data;
    expect(Object.keys(data).sort()).toEqual(['syncedAt', 'thumbnailUrl']);
    expect(prisma.historyVideo.deleteMany).toHaveBeenCalledOnce();
    expect(prisma.historyVideo.createMany).toHaveBeenCalledOnce();
  });

  it('삭제는 재검증하고, 없는 재생목록은 404다', async () => {
    const { service, prisma, revalidate } = setup();
    prisma.historyPlaylist.delete.mockResolvedValueOnce(playlistRow());
    await expect(service.remove(1n)).resolves.toEqual({
      data: { id: '1' },
      revalidated: true,
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith(['history']);

    prisma.historyPlaylist.delete.mockRejectedValueOnce(
      Object.assign(new Error('none'), { code: 'P2025' }),
    );
    await expect(service.remove(2n)).rejects.toMatchObject({ status: 404 });
  });

  it('순서 변경은 전체 id가 일치할 때만 0부터 다시 매긴다', async () => {
    const { service, prisma } = setup();
    prisma.historyPlaylist.findMany.mockImplementation(
      async (args?: { select?: unknown }) =>
        args?.select
          ? [{ id: 1n }, { id: 2n }, { id: 3n }]
          : [1n, 2n, 3n].map((id) => ({
              ...playlistRow(id),
              _count: { videos: 0 },
            })),
    );

    await service.reorder([3n, 1n, 2n]);

    expect(
      prisma.historyPlaylist.update.mock.calls.map(([arg]) => [
        arg.where.id,
        arg.data.sortOrder,
      ]),
    ).toEqual([
      [3n, 0],
      [1n, 1],
      [2n, 2],
    ]);
  });

  it('목록이 바뀐 상태(id 누락·추가)면 409이고 아무것도 바꾸지 않는다', async () => {
    const { service, prisma, revalidate } = setup();
    prisma.historyPlaylist.findMany.mockResolvedValue([{ id: 1n }, { id: 2n }]);

    await expect(service.reorder([1n])).rejects.toMatchObject({ status: 409 });
    await expect(service.reorder([1n, 2n, 3n])).rejects.toMatchObject({
      status: 409,
    });
    await expect(service.reorder([1n, 3n])).rejects.toMatchObject({
      status: 409,
    });
    expect(prisma.historyPlaylist.update).not.toHaveBeenCalled();
    expect(revalidate).not.toHaveBeenCalled();
  });
});

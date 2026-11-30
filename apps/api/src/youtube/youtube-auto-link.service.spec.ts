import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YoutubeTimeoutError,
  type YoutubeSearchClient,
  type YoutubeSearchItem,
} from './youtube-search.client.js';
import {
  YoutubeAutoLinkService,
  buildSearchQuery,
  normalizeForMatch,
  pickVideo,
} from './youtube-auto-link.service.js';

interface SongRow {
  id: bigint;
  title: string;
  singer: string | null;
  youtubeUrl: string | null;
}

/** 영상 ID는 11자(영문·숫자·-·_)여야 저장할 수 있다. */
const VIDEO_A = 'aaaaaaaaaaa';
const VIDEO_B = 'bbbbbbbbbbb';
const VIDEO_C = 'ccccccccccc';

const video = (videoId: string, title: string, channelTitle = '채널'): YoutubeSearchItem => ({
  videoId,
  title,
  description: '',
  channelTitle,
  thumbnailUrl: '',
});

function setup(
  rows: SongRow[],
  search: (query: string, calls: number) => Promise<YoutubeSearchItem[]>,
) {
  const store = new Map(rows.map((row) => [row.id, { ...row }]));
  const findUnique = vi.fn(async ({ where }: { where: { id: bigint } }) => {
    const row = store.get(where.id);
    return row ? { ...row } : null;
  });
  const updateMany = vi.fn(
    async ({ where, data }: { where: { id: bigint }; data: { youtubeUrl: string } }) => {
      const row = store.get(where.id);
      if (!row || (row.youtubeUrl !== null && row.youtubeUrl !== '')) return { count: 0 };
      row.youtubeUrl = data.youtubeUrl;
      return { count: 1 };
    },
  );
  const prisma = { setlist: { findUnique, updateMany } } as unknown as PrismaService;
  let calls = 0;
  const client: YoutubeSearchClient = {
    search: vi.fn(async (query: string) => search(query, ++calls)),
  };
  const service = new YoutubeAutoLinkService(prisma, client);
  return { service, store, client, findUnique, updateMany };
}

const song = (id: number, title: string, singer: string | null = '가수', youtubeUrl: string | null = null): SongRow => ({
  id: BigInt(id),
  title,
  singer,
  youtubeUrl,
});

describe('비교용 정규화와 검색어', () => {
  it('대소문자·공백·구두점·기호를 지운다', () => {
    expect(normalizeForMatch(' More Than  Words (Official) ')).toBe('morethanwordsofficial');
    expect(normalizeForMatch('있잖아 (ROCK VER.)')).toBe('있잖아rockver');
  });
  it('가수와 제목으로 검색어를 만들고 가수가 없으면 제목만 쓴다', () => {
    expect(buildSearchQuery('투게더!', '잔나비')).toBe('잔나비 투게더!');
    expect(buildSearchQuery('투게더!', null)).toBe('투게더!');
  });
});

describe('pickVideo — 연결할 영상 고르기', () => {
  it('곡 제목과 가수가 모두 들어 있는 영상을 곡 제목만 있는 앞선 영상보다 먼저 고른다', () => {
    const picked = pickVideo(
      [video(VIDEO_A, '투게더! 커버'), video(VIDEO_B, '잔나비 - 투게더! (Official)')],
      '투게더!',
      '잔나비',
    );
    expect(picked).toEqual({ item: expect.objectContaining({ videoId: VIDEO_B }), titleMatched: true });
  });

  it('가수가 채널 이름에만 있어도 가수가 들어 있는 것으로 본다', () => {
    const picked = pickVideo(
      [video(VIDEO_A, '화이트 live', '다른채널'), video(VIDEO_B, '화이트', '폴킴 Official')],
      '화이트',
      '폴킴',
    );
    expect(picked?.item.videoId).toBe(VIDEO_B);
  });

  it('가수가 없거나 맞는 게 없으면 곡 제목이 들어 있는 첫 영상을 고른다', () => {
    const picked = pickVideo([video(VIDEO_A, '관련 없는 영상'), video(VIDEO_B, '사랑으로 가사')], '사랑으로', null);
    expect(picked).toEqual({ item: expect.objectContaining({ videoId: VIDEO_B }), titleMatched: true });
  });

  it('곡 제목이 들어 있는 영상이 없으면 첫 영상을 고르고 확인이 필요하다고 표시한다', () => {
    const picked = pickVideo([video(VIDEO_A, '전혀 다른 제목'), video(VIDEO_B, '또 다른 제목')], '사랑으로', 'wave to earth');
    expect(picked).toEqual({ item: expect.objectContaining({ videoId: VIDEO_A }), titleMatched: false });
  });

  it('저장할 수 없는 영상 ID(형식 오류·예약어)는 후보에서 뺀다', () => {
    const picked = pickVideo([video('short', '투게더!'), video('videoseries', '투게더!'), video(VIDEO_C, '투게더!')], '투게더!', null);
    expect(picked?.item.videoId).toBe(VIDEO_C);
    expect(pickVideo([video('short', '투게더!'), video('videoseries', '투게더!')], '투게더!', null)).toBeNull();
    expect(pickVideo([], '투게더!', null)).toBeNull();
  });
});

describe('YoutubeAutoLinkService.autoLink', () => {
  it('곡마다 "가수 제목"으로 검색해 영상 주소를 저장하고 결과를 돌려준다', async () => {
    const { service, store, client } = setup([song(1, '투게더!', '잔나비')], async () => [
      video(VIDEO_A, '잔나비 - 투게더! (Official MV)', '잔나비 Official'),
    ]);

    const result = await service.autoLink(['1']);

    expect(client.search).toHaveBeenCalledExactlyOnceWith('잔나비 투게더!');
    expect(store.get(1n)?.youtubeUrl).toBe(`https://www.youtube.com/watch?v=${VIDEO_A}`);
    expect(result).toEqual({
      stopped: null,
      items: [
        {
          songId: '1',
          status: 'linked',
          url: `https://www.youtube.com/watch?v=${VIDEO_A}`,
          videoTitle: '잔나비 - 투게더! (Official MV)',
          channelTitle: '잔나비 Official',
          titleMatched: true,
          message: null,
        },
      ],
    });
  });

  it('제목이 맞지 않는 영상도 연결하되 확인이 필요하다고 표시한다', async () => {
    const { service } = setup([song(1, '사랑으로', 'wave to earth')], async () => [video(VIDEO_A, '전혀 다른 영상')]);
    const { items } = await service.autoLink(['1']);
    expect(items[0]).toMatchObject({ status: 'linked', titleMatched: false });
  });

  it('이미 연결된 곡은 검색도 저장도 하지 않고 건너뛴다(덮어쓰지 않는다)', async () => {
    const existing = 'https://www.youtube.com/watch?v=zzzzzzzzzzz';
    const { service, store, client, updateMany } = setup([song(1, '투게더!', '잔나비', existing)], async () => [video(VIDEO_A, '투게더!')]);

    const { items } = await service.autoLink(['1']);

    expect(items[0]).toMatchObject({ status: 'skipped', url: null });
    expect(client.search).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
    expect(store.get(1n)?.youtubeUrl).toBe(existing);
  });

  it('없는 곡은 건너뛴다', async () => {
    const { service, client } = setup([], async () => []);
    const { items } = await service.autoLink(['99']);
    expect(items[0]).toMatchObject({ songId: '99', status: 'skipped' });
    expect(client.search).not.toHaveBeenCalled();
  });

  it('검색 결과가 비었거나 쓸 수 있는 영상이 없으면 no_result이고 저장하지 않는다', async () => {
    const { service, store, updateMany } = setup([song(1, 'A'), song(2, 'B')], async (_query, call) =>
      call === 1 ? [] : [video('videoseries', 'B')],
    );

    const { items } = await service.autoLink(['1', '2']);

    expect(items.map((item) => item.status)).toEqual(['no_result', 'no_result']);
    expect(updateMany).not.toHaveBeenCalled();
    expect(store.get(1n)?.youtubeUrl).toBeNull();
  });

  it('검색하는 사이 다른 곳에서 연결됐으면 덮어쓰지 않고 건너뛴다', async () => {
    const { service, store } = setup([song(1, '투게더!', '잔나비')], async () => {
      // 검색이 끝나기 전에 관리자가 직접 연결한 상황
      const row = store.get(1n);
      if (row) row.youtubeUrl = 'https://www.youtube.com/watch?v=zzzzzzzzzzz';
      return [video(VIDEO_A, '투게더!')];
    });

    const { items } = await service.autoLink(['1']);

    expect(items[0]).toMatchObject({ status: 'skipped' });
    expect(store.get(1n)?.youtubeUrl).toBe('https://www.youtube.com/watch?v=zzzzzzzzzzz');
  });

  it('곡 하나의 검색 실패는 그 곡만 error로 두고 다음 곡을 계속 처리한다', async () => {
    const { service, store } = setup([song(1, 'A'), song(2, 'B')], async (_query, call) => {
      if (call === 1) throw new YoutubeTimeoutError('시간 초과');
      return [video(VIDEO_B, 'B')];
    });

    const { items, stopped } = await service.autoLink(['1', '2']);

    expect(stopped).toBeNull();
    expect(items.map((item) => item.status)).toEqual(['error', 'linked']);
    expect(store.get(1n)?.youtubeUrl).toBeNull();
    expect(store.get(2n)?.youtubeUrl).toBe(`https://www.youtube.com/watch?v=${VIDEO_B}`);
  });

  it('쿼터 초과면 남은 곡을 검색하지 않고 quota로 멈춘다(앞서 연결한 곡은 유지된다)', async () => {
    const { service, store, client } = setup([song(1, 'A'), song(2, 'B'), song(3, 'C')], async (_query, call) => {
      if (call === 2) throw new YoutubeQuotaExceededError('쿼터');
      return [video(VIDEO_A, 'A')];
    });

    const { items, stopped } = await service.autoLink(['1', '2', '3']);

    expect(stopped).toBe('quota');
    expect(items.map((item) => item.songId)).toEqual(['1']);
    expect(client.search).toHaveBeenCalledTimes(2);
    expect(store.get(1n)?.youtubeUrl).not.toBeNull();
    expect(store.get(3n)?.youtubeUrl).toBeNull();
  });

  it('키 오류면 key로 멈춘다', async () => {
    const { service, client } = setup([song(1, 'A'), song(2, 'B')], async () => {
      throw new YoutubeApiKeyError('키');
    });

    const { items, stopped } = await service.autoLink(['1', '2']);

    expect(stopped).toBe('key');
    expect(items).toEqual([]);
    expect(client.search).toHaveBeenCalledOnce();
  });

  it('곡은 요청한 순서대로 하나씩 처리한다', async () => {
    const order: string[] = [];
    const { service } = setup([song(1, 'A'), song(2, 'B'), song(3, 'C')], async (query) => {
      order.push(query);
      return [];
    });
    await service.autoLink(['3', '1', '2']);
    expect(order).toEqual(['가수 C', '가수 A', '가수 B']);
  });

  it('API 키가 없어 클라이언트가 null이면 DB에 접근하지 않고 503으로 이유를 알려 준다', async () => {
    const findUnique = vi.fn();
    const prisma = { setlist: { findUnique, updateMany: vi.fn() } } as unknown as PrismaService;
    const service = new YoutubeAutoLinkService(prisma, null);

    await expect(service.autoLink(['1'])).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('곡 id 형식이 올바르지 않으면 검색 전에 400이다', async () => {
    const { service, client } = setup([], async () => []);
    await expect(service.autoLink(['abc'])).rejects.toBeInstanceOf(BadRequestException);
    expect(client.search).not.toHaveBeenCalled();
  });
});

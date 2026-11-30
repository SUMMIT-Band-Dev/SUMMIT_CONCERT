import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YoutubeTimeoutError,
  YoutubeUpstreamError,
} from '../youtube/youtube-search.client.js';
import {
  HttpYoutubePlaylistClient,
  parseIsoDuration,
} from './youtube-playlist.client.js';

const KEY = 'AIza-test-key-0123456789-abcdefghij';
const PLAYLIST = 'PLabcdefghij1234567890';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function errorBody(reason: string, status: number): Response {
  return json(
    { error: { errors: [{ reason }], message: '비밀 메시지' } },
    status,
  );
}

function video(id: string, title = `영상 ${id}`) {
  return {
    id,
    snippet: {
      title,
      channelTitle: '써밋',
      thumbnails: {
        default: { url: `https://i.ytimg.com/vi/${id}/default.jpg` },
        medium: { url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` },
        high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` },
      },
    },
    contentDetails: { duration: 'PT3M5S' },
  };
}

/** URL의 경로(playlists / playlistItems / videos)로 응답을 고르는 가짜 fetch */
function stubFetch(handlers: Record<string, (url: URL) => Response>) {
  const calls: URL[] = [];
  const fetchMock = vi.fn(async (input: URL | string, init?: RequestInit) => {
    const url = new URL(input.toString());
    calls.push(url);
    expect(init?.headers).toMatchObject({ 'X-goog-api-key': KEY });
    const name = url.pathname.split('/').pop() as string;
    const handler = handlers[name];
    if (!handler) throw new Error(`예상하지 못한 호출: ${name}`);
    return handler(url);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('HttpYoutubePlaylistClient', () => {
  it('재생목록 제목·대표 이미지와 영상 정보를 재생목록 순서대로 돌려준다', async () => {
    const { calls } = stubFetch({
      playlists: () =>
        json({
          items: [
            {
              snippet: {
                title: '2026 여름 정기공연',
                thumbnails: {
                  medium: { url: 'https://i.ytimg.com/vi/a/mqdefault.jpg' },
                  maxres: { url: 'https://i.ytimg.com/vi/a/maxresdefault.jpg' },
                },
              },
            },
          ],
        }),
      playlistItems: () =>
        json({
          items: [
            { contentDetails: { videoId: 'bbb' } },
            { contentDetails: { videoId: 'aaa' } },
          ],
        }),
      // videos.list는 요청 순서와 무관하게 돌려준다 — 우리가 재생목록 순서로 다시 맞춘다
      videos: () => json({ items: [video('aaa'), video('bbb')] }),
    });

    const result = await new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
      PLAYLIST,
    );

    expect(result).toEqual({
      playlistId: PLAYLIST,
      title: '2026 여름 정기공연',
      thumbnailUrl: 'https://i.ytimg.com/vi/a/maxresdefault.jpg',
      truncated: false,
      videos: [
        {
          videoId: 'bbb',
          title: '영상 bbb',
          channelTitle: '써밋',
          thumbnailUrl: 'https://i.ytimg.com/vi/bbb/mqdefault.jpg',
          durationSeconds: 185,
        },
        {
          videoId: 'aaa',
          title: '영상 aaa',
          channelTitle: '써밋',
          thumbnailUrl: 'https://i.ytimg.com/vi/aaa/mqdefault.jpg',
          durationSeconds: 185,
        },
      ],
    });
    // 키는 URL이 아니라 헤더로만 보낸다
    for (const url of calls) expect(url.toString()).not.toContain(KEY);
    expect(calls.map((url) => url.pathname.split('/').pop())).toEqual([
      'playlists',
      'playlistItems',
      'videos',
    ]);
  });

  it('비공개·삭제된 영상(videos.list에 없는 영상)은 버린다', async () => {
    stubFetch({
      playlists: () => json({ items: [{ snippet: { title: '제목' } }] }),
      playlistItems: () =>
        json({
          items: [
            { contentDetails: { videoId: 'aaa' } },
            { contentDetails: { videoId: 'gone' } },
            { contentDetails: {} },
          ],
        }),
      videos: () => json({ items: [video('aaa')] }),
    });

    const result = await new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
      PLAYLIST,
    );
    expect(result?.videos.map((item) => item.videoId)).toEqual(['aaa']);
  });

  it('영상이 50개를 넘으면 쪽을 나눠 읽고 videos.list도 50개씩 부른다', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => `v${index}`);
    const { calls } = stubFetch({
      playlists: () => json({ items: [{ snippet: { title: '큰 목록' } }] }),
      playlistItems: (url) => {
        const token = url.searchParams.get('pageToken');
        const start = token ? Number(token) : 0;
        const slice = ids.slice(start, start + 50);
        const next = start + 50 < ids.length ? String(start + 50) : undefined;
        return json({
          items: slice.map((videoId) => ({ contentDetails: { videoId } })),
          nextPageToken: next,
        });
      },
      videos: (url) =>
        json({
          items: (url.searchParams.get('id') ?? '')
            .split(',')
            .map((id) => video(id)),
        }),
    });

    const result = await new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
      PLAYLIST,
    );

    expect(result?.videos).toHaveLength(120);
    expect(result?.truncated).toBe(false);
    const names = calls.map((url) => url.pathname.split('/').pop());
    expect(names.filter((name) => name === 'playlistItems')).toHaveLength(3);
    expect(names.filter((name) => name === 'videos')).toHaveLength(3);
  });

  it('상한(200개)을 넘으면 앞에서부터 자르고 truncated로 알린다', async () => {
    const ids = Array.from({ length: 260 }, (_, index) => `v${index}`);
    stubFetch({
      playlists: () =>
        json({ items: [{ snippet: { title: '아주 큰 목록' } }] }),
      playlistItems: (url) => {
        const start = Number(url.searchParams.get('pageToken') ?? 0);
        const slice = ids.slice(start, start + 50);
        return json({
          items: slice.map((videoId) => ({ contentDetails: { videoId } })),
          nextPageToken:
            start + 50 < ids.length ? String(start + 50) : undefined,
        });
      },
      videos: (url) =>
        json({
          items: (url.searchParams.get('id') ?? '')
            .split(',')
            .map((id) => video(id)),
        }),
    });

    const result = await new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
      PLAYLIST,
    );
    expect(result?.videos).toHaveLength(200);
    expect(result?.videos[0].videoId).toBe('v0');
    expect(result?.videos[199].videoId).toBe('v199');
    expect(result?.truncated).toBe(true);
  });

  it('재생목록이 없거나 비공개면 null이다 (빈 목록·404·playlistItemsNotAccessible)', async () => {
    stubFetch({ playlists: () => json({ items: [] }) });
    await expect(
      new HttpYoutubePlaylistClient(KEY).fetchPlaylist(PLAYLIST),
    ).resolves.toBeNull();

    stubFetch({
      playlists: () => json({ items: [{ snippet: { title: '제목' } }] }),
      playlistItems: () => errorBody('playlistNotFound', 404),
    });
    await expect(
      new HttpYoutubePlaylistClient(KEY).fetchPlaylist(PLAYLIST),
    ).resolves.toBeNull();

    stubFetch({
      playlists: () => json({ items: [{ snippet: { title: '제목' } }] }),
      playlistItems: () => errorBody('playlistItemsNotAccessible', 403),
    });
    await expect(
      new HttpYoutubePlaylistClient(KEY).fetchPlaylist(PLAYLIST),
    ).resolves.toBeNull();
  });

  it('실패를 쿼터·키·타임아웃·기타로 갈라서 던지고 메시지에 본문·키를 싣지 않는다', async () => {
    const cases: Array<[Response, new (...args: never[]) => Error]> = [
      [errorBody('quotaExceeded', 403), YoutubeQuotaExceededError],
      [errorBody('dailyLimitExceeded', 403), YoutubeQuotaExceededError],
      [errorBody('forbidden', 403), YoutubeApiKeyError],
      [errorBody('keyInvalid', 400), YoutubeApiKeyError],
      [json({}, 401), YoutubeApiKeyError],
      [json({}, 429), YoutubeQuotaExceededError],
      [json({}, 500), YoutubeUpstreamError],
    ];
    for (const [response, errorType] of cases) {
      stubFetch({ playlists: () => response.clone() });
      const promise = new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
        PLAYLIST,
      );
      await expect(promise).rejects.toBeInstanceOf(errorType);
      await promise.catch((error: Error) => {
        expect(error.message).not.toContain(KEY);
        expect(error.message).not.toContain('비밀 메시지');
      });
    }

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('timeout'), { name: 'TimeoutError' }),
        ),
    );
    await expect(
      new HttpYoutubePlaylistClient(KEY).fetchPlaylist(PLAYLIST),
    ).rejects.toBeInstanceOf(YoutubeTimeoutError);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error(`연결 실패 ${KEY}`)),
    );
    const failure = new HttpYoutubePlaylistClient(KEY).fetchPlaylist(PLAYLIST);
    await expect(failure).rejects.toBeInstanceOf(YoutubeUpstreamError);
    await failure.catch((error: Error) =>
      expect(error.message).not.toContain(KEY),
    );
  });

  it('https가 아닌 썸네일 주소는 쓰지 않는다', async () => {
    stubFetch({
      playlists: () =>
        json({
          items: [
            {
              snippet: {
                title: '제목',
                thumbnails: { high: { url: 'http://insecure.example/a.jpg' } },
              },
            },
          ],
        }),
      playlistItems: () =>
        json({ items: [{ contentDetails: { videoId: 'aaa' } }] }),
      videos: () =>
        json({
          items: [
            {
              ...video('aaa'),
              snippet: {
                title: '영상',
                thumbnails: { medium: { url: 'javascript:alert(1)' } },
              },
            },
          ],
        }),
    });
    const result = await new HttpYoutubePlaylistClient(KEY).fetchPlaylist(
      PLAYLIST,
    );
    expect(result?.thumbnailUrl).toBeNull();
    expect(result?.videos[0].thumbnailUrl).toBeNull();
  });
});

describe('parseIsoDuration', () => {
  it.each([
    ['PT3M5S', 185],
    ['PT1H2M3S', 3723],
    ['PT45S', 45],
    ['PT10M', 600],
    ['PT2H', 7200],
    ['P1DT1H', 90_000],
  ])('%s → %i초', (input, seconds) => {
    expect(parseIsoDuration(input)).toBe(seconds);
  });

  it.each([['P0D'], ['PT0S'], [''], ['3분'], [null], [undefined], [185]])(
    '해석할 수 없거나 0이면 null이다: %s',
    (input) => {
      expect(parseIsoDuration(input)).toBeNull();
    },
  );
});

import { Injectable } from '@nestjs/common';
import { isTimeoutError } from '../common/abort.js';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YoutubeTimeoutError,
  YoutubeUpstreamError,
  readErrorReason,
} from '../youtube/youtube-search.client.js';
import { YOUTUBE_API_KEY_HEADER } from '../youtube/youtube-search.constants.js';
import {
  PLAYLIST_VIDEOS_MAX,
  YOUTUBE_PAGE_SIZE,
  YOUTUBE_PLAYLISTS_ENDPOINT,
  YOUTUBE_PLAYLIST_ITEMS_ENDPOINT,
  YOUTUBE_PLAYLIST_TIMEOUT_MS,
  YOUTUBE_VIDEOS_ENDPOINT,
} from './history.constants.js';

export const YOUTUBE_PLAYLIST_CLIENT = 'YOUTUBE_PLAYLIST_CLIENT';

export interface PlaylistVideoSnapshot {
  videoId: string;
  title: string;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  /** 길이를 알 수 없으면(예: 예정된 라이브) null */
  durationSeconds: number | null;
}

/** 유튜브에서 읽은 재생목록 한 개의 내용. 저장 직전의 원본이다. */
export interface PlaylistSnapshot {
  playlistId: string;
  title: string;
  thumbnailUrl: string | null;
  /** 재생목록 순서 그대로. 비공개·삭제된 영상은 빠져 있다 */
  videos: PlaylistVideoSnapshot[];
  /** 영상이 상한(`PLAYLIST_VIDEOS_MAX`)을 넘어 뒤쪽을 잘랐는지 */
  truncated: boolean;
}

export interface YoutubePlaylistClient {
  /** 재생목록이 없거나 비공개여서 읽을 수 없으면 null */
  fetchPlaylist(playlistId: string): Promise<PlaylistSnapshot | null>;
}

/** 이 재생목록을 읽을 수 없음(없음·비공개). 호출자에게는 null로 바뀌어 전달된다. */
class PlaylistUnavailableError extends Error {}

/**
 * 유튜브 Data API로 재생목록을 읽는다.
 *
 * 호출: `playlists.list`(제목·대표 이미지) → `playlistItems.list`(영상 번호, 50개씩) → `videos.list`(제목·채널·썸네일·길이, 50개씩).
 * 각각 쿼터 1점이라 영상 200개여도 9점이다. 검색(`search.list`, 100점)과는 별개다.
 *
 * 영상 정보의 **기준은 `videos.list`**다. 비공개·삭제된 영상은 재생목록에는 남아 있어도 이 응답에 없으므로, 응답에 없는 영상은 버린다.
 * 키는 헤더로만 보내고(URL에 키가 없다), 오류 메시지에는 URL도 응답 본문도 싣지 않는다.
 */
@Injectable()
export class HttpYoutubePlaylistClient implements YoutubePlaylistClient {
  constructor(private readonly apiKey: string) {}

  async fetchPlaylist(playlistId: string): Promise<PlaylistSnapshot | null> {
    try {
      return await this.read(playlistId);
    } catch (error) {
      if (error instanceof PlaylistUnavailableError) return null;
      throw error;
    }
  }

  private async read(playlistId: string): Promise<PlaylistSnapshot | null> {
    const meta = (await this.get(YOUTUBE_PLAYLISTS_ENDPOINT, {
      part: 'snippet',
      id: playlistId,
      maxResults: '1',
    })) as { items?: Array<{ snippet?: Record<string, unknown> }> };
    const snippet = meta.items?.[0]?.snippet;
    if (!snippet) return null; // 없는 번호이거나 비공개 재생목록

    const videoIds: string[] = [];
    let truncated = false;
    let pageToken: string | undefined;
    do {
      const page = (await this.get(YOUTUBE_PLAYLIST_ITEMS_ENDPOINT, {
        part: 'contentDetails',
        playlistId,
        maxResults: String(YOUTUBE_PAGE_SIZE),
        ...(pageToken ? { pageToken } : {}),
      })) as {
        items?: Array<{ contentDetails?: { videoId?: unknown } }>;
        nextPageToken?: unknown;
      };
      for (const item of page.items ?? []) {
        const id = item.contentDetails?.videoId;
        if (typeof id === 'string' && id !== '') videoIds.push(id);
      }
      pageToken =
        typeof page.nextPageToken === 'string' && page.nextPageToken
          ? page.nextPageToken
          : undefined;
      if (videoIds.length >= PLAYLIST_VIDEOS_MAX) {
        truncated =
          videoIds.length > PLAYLIST_VIDEOS_MAX || pageToken !== undefined;
        videoIds.length = Math.min(videoIds.length, PLAYLIST_VIDEOS_MAX);
        break;
      }
    } while (pageToken);

    const detailsById = new Map<string, PlaylistVideoSnapshot>();
    for (let start = 0; start < videoIds.length; start += YOUTUBE_PAGE_SIZE) {
      const ids = [
        ...new Set(videoIds.slice(start, start + YOUTUBE_PAGE_SIZE)),
      ];
      const body = (await this.get(YOUTUBE_VIDEOS_ENDPOINT, {
        part: 'snippet,contentDetails',
        id: ids.join(','),
        maxResults: String(YOUTUBE_PAGE_SIZE),
      })) as { items?: unknown[] };
      for (const raw of body.items ?? []) {
        const video = toVideoSnapshot(raw);
        if (video) detailsById.set(video.videoId, video);
      }
    }

    const videos: PlaylistVideoSnapshot[] = [];
    for (const id of videoIds) {
      const video = detailsById.get(id);
      if (video) videos.push(video);
    }

    return {
      playlistId,
      title: asText(snippet.title),
      thumbnailUrl: pickThumbnail(snippet.thumbnails, PLAYLIST_THUMBNAIL_ORDER),
      videos,
      truncated,
    };
  }

  private async get(
    endpoint: string,
    params: Record<string, string>,
  ): Promise<unknown> {
    const url = new URL(endpoint);
    for (const [key, value] of Object.entries(params))
      url.searchParams.set(key, value);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { [YOUTUBE_API_KEY_HEADER]: this.apiKey },
        signal: AbortSignal.timeout(YOUTUBE_PLAYLIST_TIMEOUT_MS),
      });
    } catch (error) {
      if (isTimeoutError(error)) {
        throw new YoutubeTimeoutError(
          `유튜브 재생목록 요청이 ${YOUTUBE_PLAYLIST_TIMEOUT_MS}ms 안에 끝나지 않았습니다.`,
        );
      }
      // 원본 오류를 붙이지 않는다. fetch 예외 메시지에 요청 URL이 섞일 수 있다.
      throw new YoutubeUpstreamError('유튜브 재생목록 요청에 실패했습니다.');
    }

    if (!response.ok) throw await classify(response);

    try {
      return await response.json();
    } catch {
      throw new YoutubeUpstreamError('유튜브 응답을 해석하지 못했습니다.');
    }
  }
}

/**
 * 실패 응답을 분류한다. 본문은 `reason`(구글이 정의한 닫힌 집합)을 뽑는 데만 쓰고 메시지에 싣지 않는다.
 * 키 문제와 쿼터 문제는 대응이 완전히 달라서(설정을 고친다 / 내일 다시) 갈라 둔다.
 */
async function classify(response: Response): Promise<Error> {
  const reason = await readErrorReason(response);

  if (response.status === 404) return new PlaylistUnavailableError();
  if (response.status === 403) {
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
      return new YoutubeQuotaExceededError(
        '유튜브 일일 조회 쿼터를 초과했습니다.',
      );
    }
    // 비공개 재생목록: 키로는 영상 목록을 읽을 수 없다
    if (reason === 'playlistItemsNotAccessible')
      return new PlaylistUnavailableError();
    return new YoutubeApiKeyError(
      `유튜브 API가 요청을 거부했습니다 (reason=${reason ?? 'unknown'}).`,
    );
  }
  if (response.status === 400 || response.status === 401) {
    return new YoutubeApiKeyError(
      `유튜브 API 인증에 실패했습니다 (HTTP ${response.status}, reason=${reason ?? 'unknown'}).`,
    );
  }
  if (response.status === 429) {
    return new YoutubeQuotaExceededError(
      '유튜브 API가 요청 빈도를 제한했습니다.',
    );
  }
  return new YoutubeUpstreamError(
    `유튜브 재생목록 조회가 실패했습니다 (HTTP ${response.status}).`,
    response.status,
  );
}

function toVideoSnapshot(raw: unknown): PlaylistVideoSnapshot | null {
  const item = raw as {
    id?: unknown;
    snippet?: Record<string, unknown>;
    contentDetails?: { duration?: unknown };
  };
  if (typeof item?.id !== 'string' || item.id === '') return null;
  const snippet = item.snippet ?? {};
  const title = asText(snippet.title);
  if (!title) return null;

  return {
    videoId: item.id,
    title,
    channelTitle: asText(snippet.channelTitle) || null,
    thumbnailUrl: pickThumbnail(snippet.thumbnails, VIDEO_THUMBNAIL_ORDER),
    durationSeconds: parseIsoDuration(item.contentDetails?.duration),
  };
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// 재생목록 대표 이미지는 갤러리에서 크게 보이므로 큰 것부터, 영상 썸네일은 목록에서 작게 보이므로 16:9인 중간 크기부터 고른다.
const PLAYLIST_THUMBNAIL_ORDER = [
  'maxres',
  'standard',
  'high',
  'medium',
  'default',
] as const;
const VIDEO_THUMBNAIL_ORDER = ['medium', 'high', 'default'] as const;

function pickThumbnail(
  thumbnails: unknown,
  order: readonly string[],
): string | null {
  const map = thumbnails as Record<string, { url?: unknown }> | undefined;
  for (const size of order) {
    const url = map?.[size]?.url;
    // https만 받는다. 이 값은 공개 사이트의 이미지 주소로 그대로 쓰인다
    if (typeof url === 'string' && url.startsWith('https://')) return url;
  }
  return null;
}

/** ISO 8601 길이(`PT1H2M3S`, `P1DT2H`)를 초로 바꾼다. 해석할 수 없거나 0이면 null이다. */
export function parseIsoDuration(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
    value,
  );
  if (!match) return null;
  const [, days, hours, minutes, seconds] = match;
  const total =
    Number(days ?? 0) * 86_400 +
    Number(hours ?? 0) * 3_600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0);
  return total > 0 ? total : null;
}

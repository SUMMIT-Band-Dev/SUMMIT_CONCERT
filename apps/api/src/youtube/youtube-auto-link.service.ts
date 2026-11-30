import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { parseBigIntId } from '../common/parse-bigint.pipe.js';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YOUTUBE_SEARCH_CLIENT,
  type YoutubeSearchClient,
  type YoutubeSearchItem,
} from './youtube-search.client.js';
import { YOUTUBE_API_KEY_MISSING_MESSAGE } from './youtube-search.constants.js';
import { isStorableVideoId, toWatchUrl } from './youtube-video-id.js';

export type AutoLinkStatus = 'linked' | 'skipped' | 'no_result' | 'error';

/** 곡 하나의 처리 결과. 어드민이 목록으로 보여 주며 사람이 검증한다. */
export interface AutoLinkItem {
  songId: string;
  status: AutoLinkStatus;
  /** 연결한 영상 주소. `linked`일 때만 값이 있다. */
  url: string | null;
  videoTitle: string | null;
  channelTitle: string | null;
  /** 영상 제목에 곡 제목이 들어 있으면 true. false인 연결은 틀렸을 가능성이 커서 사람이 확인해야 한다. */
  titleMatched: boolean;
  /** `skipped`·`no_result`·`error`의 이유(사람이 읽는 문장) */
  message: string | null;
}

export interface AutoLinkResponse {
  items: AutoLinkItem[];
  /** 검색을 계속할 수 없어 남은 곡을 처리하지 않고 멈춘 이유. 끝까지 처리했으면 null. */
  stopped: 'quota' | 'key' | null;
}

/** 비교용 정규화: 대소문자·공백·구두점·기호를 지운다. 저장값에는 쓰지 않는다. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

export interface PickedVideo {
  item: YoutubeSearchItem;
  titleMatched: boolean;
}

/**
 * 검색 결과에서 연결할 영상을 고른다.
 *
 * 순서는 **YouTube가 준 원본 순서**를 따른다 — 예전에 공식 MV 점수로 다시 정렬해 봤더니
 * 실측 5곡에서 정답이 오히려 뒤로 밀려 점수 정렬을 쓰지 않기로 했다. 대신 아래 순서로 고른다.
 *
 * 1. 영상 제목에 곡 제목이 들어 있고, 제목·채널 이름에 가수도 들어 있는 첫 영상
 * 2. 영상 제목에 곡 제목이 들어 있는 첫 영상
 * 3. 그런 영상이 없으면 첫 영상 (`titleMatched: false` — 틀렸을 가능성이 커서 사람이 확인해야 한다)
 *
 * 영상 ID 형식이 올바르지 않거나 예약어인 결과는 처음부터 후보에서 뺀다.
 */
export function pickVideo(
  items: readonly YoutubeSearchItem[],
  title: string,
  singer: string | null,
): PickedVideo | null {
  const candidates = items.filter((item) => isStorableVideoId(item.videoId));
  if (candidates.length === 0) {
    return null;
  }

  const wantedTitle = normalizeForMatch(title);
  const wantedSinger = singer ? normalizeForMatch(singer) : '';
  const hasTitle = (item: YoutubeSearchItem) =>
    wantedTitle !== '' && normalizeForMatch(item.title).includes(wantedTitle);
  const hasSinger = (item: YoutubeSearchItem) =>
    wantedSinger !== '' &&
    (normalizeForMatch(item.title).includes(wantedSinger) ||
      normalizeForMatch(item.channelTitle).includes(wantedSinger));

  const matched =
    candidates.find((item) => hasTitle(item) && hasSinger(item)) ??
    candidates.find(hasTitle);

  return matched
    ? { item: matched, titleMatched: true }
    : { item: candidates[0], titleMatched: false };
}

/** 검색어: 가수와 곡 제목. 가수가 없으면 제목만 쓴다. */
export function buildSearchQuery(title: string, singer: string | null): string {
  return `${singer ?? ''} ${title}`.trim();
}

@Injectable()
export class YoutubeAutoLinkService {
  private readonly logger = new Logger(YoutubeAutoLinkService.name);

  constructor(
    private readonly prisma: PrismaService,
    /** 서버에 API 키가 없으면 null이다(서버는 키 없이도 기동한다). */
    @Inject(YOUTUBE_SEARCH_CLIENT)
    private readonly client: YoutubeSearchClient | null,
  ) {}

  /**
   * 미연결 곡을 유튜브에서 검색해 첫 번째로 알맞은 영상에 연결한다.
   *
   * - 이미 연결된 곡은 **절대 덮어쓰지 않는다**(건너뜀). 저장도 `youtubeUrl`이 비어 있을 때만 한다.
   * - 곡은 하나씩 차례로 처리한다. 쿼터 초과·키 오류가 나면 남은 곡을 처리하지 않고 `stopped`로 알린다.
   * - 곡 하나의 검색 실패(시간 초과·업스트림 오류)는 그 곡만 `error`로 두고 다음 곡으로 넘어간다.
   */
  async autoLink(rawSongIds: readonly string[]): Promise<AutoLinkResponse> {
    if (!this.client) {
      throw new ServiceUnavailableException(YOUTUBE_API_KEY_MISSING_MESSAGE);
    }
    const client = this.client;

    const songIds = rawSongIds.map((raw) => {
      const id = parseBigIntId(raw);
      if (id === null) {
        throw new BadRequestException(`곡 id 형식이 올바르지 않습니다: ${raw}`);
      }
      return id;
    });

    const items: AutoLinkItem[] = [];
    let stopped: AutoLinkResponse['stopped'] = null;

    for (const songId of songIds) {
      const song = await this.prisma.setlist.findUnique({
        where: { id: songId },
        select: { id: true, title: true, singer: true, youtubeUrl: true },
      });

      if (!song) {
        items.push(emptyItem(songId, 'skipped', '곡을 찾을 수 없습니다.'));
        continue;
      }
      if (song.youtubeUrl && song.youtubeUrl.trim() !== '') {
        items.push(emptyItem(songId, 'skipped', '이미 영상이 연결된 곡입니다.'));
        continue;
      }

      let results: YoutubeSearchItem[];
      try {
        results = await client.search(buildSearchQuery(song.title, song.singer));
      } catch (error) {
        if (error instanceof YoutubeQuotaExceededError) {
          stopped = 'quota';
          break;
        }
        if (error instanceof YoutubeApiKeyError) {
          this.logger.error(`유튜브 API 키 오류로 자동 연결을 멈춥니다: ${error.message}`);
          stopped = 'key';
          break;
        }
        this.logger.warn(
          `유튜브 검색 실패 (songId=${songId}): ${error instanceof Error ? error.message : 'unknown'}`,
        );
        items.push(emptyItem(songId, 'error', '유튜브 검색에 실패했습니다. 잠시 뒤 다시 시도해 주세요.'));
        continue;
      }

      const picked = pickVideo(results, song.title, song.singer);
      if (!picked) {
        items.push(emptyItem(songId, 'no_result', '검색 결과에서 연결할 영상을 찾지 못했습니다.'));
        continue;
      }

      const url = toWatchUrl(picked.item.videoId);
      // 검색하는 사이 다른 곳에서 연결됐을 수 있어, 아직 비어 있을 때만 저장한다
      const saved = await this.prisma.setlist.updateMany({
        where: { id: songId, OR: [{ youtubeUrl: null }, { youtubeUrl: '' }] },
        data: { youtubeUrl: url },
      });
      if (saved.count === 0) {
        items.push(emptyItem(songId, 'skipped', '검색하는 사이 이미 연결되어 건너뛰었습니다.'));
        continue;
      }

      items.push({
        songId: songId.toString(),
        status: 'linked',
        url,
        videoTitle: picked.item.title,
        channelTitle: picked.item.channelTitle,
        titleMatched: picked.titleMatched,
        message: null,
      });
    }

    return { items, stopped };
  }
}

function emptyItem(songId: bigint, status: AutoLinkStatus, message: string): AutoLinkItem {
  return {
    songId: songId.toString(),
    status,
    url: null,
    videoTitle: null,
    channelTitle: null,
    titleMatched: false,
    message,
  };
}

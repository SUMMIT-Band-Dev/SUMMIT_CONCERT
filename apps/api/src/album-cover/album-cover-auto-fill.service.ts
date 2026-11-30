import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { parseBigIntId } from '../common/parse-bigint.pipe.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ITUNES_BLOCKED_RETRY_SECONDS } from './album-cover.constants.js';
import {
  buildSearchTerm,
  toAlbumCoverCandidates,
} from './album-cover.mapper.js';
import { pickCover } from './album-cover-match.js';
import { checkAlbumCoverUrl } from './album-cover-url.js';
import {
  ITUNES_CLIENT,
  ItunesTimeoutError,
  ItunesUpstreamError,
  type ItunesClient,
} from './itunes.client.js';
import { OutboundRateLimiter } from './outbound-rate-limiter.js';

export type AutoFillStatus = 'filled' | 'skipped' | 'no_result' | 'error';

/** 곡 하나의 처리 결과. 어드민이 목록으로 보여 주며 사람이 검증한다. */
export interface AutoFillItem {
  songId: string;
  status: AutoFillStatus;
  /** 반영한 커버 주소(600x600). `filled`일 때만 값이 있다. */
  albumCoverUrl: string | null;
  /** 커버를 가져온 트랙·가수·앨범. 사람이 곡과 맞는지 확인하는 근거다. */
  trackName: string | null;
  artistName: string | null;
  collectionName: string | null;
  /** 곡 제목과 가수가 모두 맞으면 true. false인 반영은 틀렸을 가능성이 커서 사람이 확인해야 한다. */
  matched: boolean;
  /** `skipped`·`no_result`·`error`의 이유(사람이 읽는 문장) */
  message: string | null;
}

export interface AutoFillResponse {
  items: AutoFillItem[];
  /** 호출 상한에 걸려 남은 곡을 처리하지 않고 멈췄는지. 끝까지 처리했으면 null. */
  stopped: 'rate_limit' | null;
  /** `stopped`일 때, 몇 초 뒤에 이어서 보내면 되는지 */
  retryAfterSeconds: number | null;
}

function emptyItem(
  songId: bigint,
  status: AutoFillStatus,
  message: string,
): AutoFillItem {
  return {
    songId: songId.toString(),
    status,
    albumCoverUrl: null,
    trackName: null,
    artistName: null,
    collectionName: null,
    matched: false,
    message,
  };
}

@Injectable()
export class AlbumCoverAutoFillService {
  private readonly logger = new Logger(AlbumCoverAutoFillService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ITUNES_CLIENT) private readonly itunes: ItunesClient,
    private readonly rateLimiter: OutboundRateLimiter,
  ) {}

  /**
   * 앨범 커버가 없는 곡을 iTunes에서 검색해 가장 알맞은 후보를 반영한다.
   *
   * - 이미 커버가 있는 곡은 **절대 덮어쓰지 않는다**(건너뜀). 저장도 `albumCoverUrl`이 비어 있을 때만 한다.
   * - 곡은 하나씩 차례로 처리한다. iTunes 호출 상한(분당 15회)에 걸리면 남은 곡을 처리하지 않고
   *   `stopped`와 기다릴 시간을 돌려준다 — 어드민이 그 시간만큼 기다렸다가 남은 곡을 다시 보낸다.
   * - 곡 하나의 검색 실패(시간 초과·업스트림 오류)는 그 곡만 `error`로 두고 다음 곡으로 넘어간다.
   * - 고르는 기준은 `pickCover`다. 곡 제목·가수가 맞지 않는 선택은 `matched: false`로 표시한다.
   */
  async autoFill(rawSongIds: readonly string[]): Promise<AutoFillResponse> {
    const songIds = rawSongIds.map((raw) => {
      const id = parseBigIntId(raw);
      if (id === null) {
        throw new BadRequestException(`곡 id 형식이 올바르지 않습니다: ${raw}`);
      }
      return id;
    });

    const items: AutoFillItem[] = [];

    for (const songId of songIds) {
      const song = await this.prisma.setlist.findUnique({
        where: { id: songId },
        select: { id: true, title: true, singer: true, albumCoverUrl: true },
      });

      if (!song) {
        items.push(emptyItem(songId, 'skipped', '곡을 찾을 수 없습니다.'));
        continue;
      }
      if (song.albumCoverUrl && song.albumCoverUrl.trim() !== '') {
        items.push(
          emptyItem(songId, 'skipped', '이미 앨범 커버가 있는 곡입니다.'),
        );
        continue;
      }

      // 슬롯은 외부 호출 직전에만 소모한다(곡이 없거나 이미 있는 곡이 예산을 쓰지 않게)
      const slot = this.rateLimiter.tryAcquire();
      if (!slot.allowed) {
        return {
          items,
          stopped: 'rate_limit',
          retryAfterSeconds: slot.retryAfterSeconds,
        };
      }

      let candidates;
      try {
        const tracks = await this.itunes.search(
          buildSearchTerm(song.title, song.singer),
        );
        candidates = toAlbumCoverCandidates(tracks);
      } catch (error) {
        if (
          error instanceof ItunesUpstreamError &&
          (error.status === 403 || error.status === 429)
        ) {
          this.logger.warn(
            `iTunes가 요청을 거절해 자동 채우기를 멈춥니다 (HTTP ${error.status}).`,
          );
          return {
            items,
            stopped: 'rate_limit',
            retryAfterSeconds: ITUNES_BLOCKED_RETRY_SECONDS,
          };
        }
        this.logger.warn(
          `iTunes 검색 실패 (songId=${songId}): ${error instanceof Error ? error.message : 'unknown'}`,
        );
        items.push(
          emptyItem(
            songId,
            'error',
            error instanceof ItunesTimeoutError
              ? '검색이 지연돼 결과를 가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.'
              : '앨범 검색 서비스에서 결과를 가져오지 못했습니다. 잠시 뒤 다시 시도해 주세요.',
          ),
        );
        continue;
      }

      const picked = pickCover(candidates, song.title, song.singer);
      if (!picked) {
        items.push(
          emptyItem(
            songId,
            'no_result',
            '검색 결과에서 사용할 앨범 커버를 찾지 못했습니다.',
          ),
        );
        continue;
      }

      const url = picked.candidate.artworkUrl;
      // 공개 사이트가 그대로 그리는 주소라 저장 전에 한 번 더 검증한다(수동 반영과 같은 규칙)
      if (checkAlbumCoverUrl(url) !== null) {
        items.push(
          emptyItem(
            songId,
            'error',
            '허용되지 않은 형식의 커버 주소라 반영하지 않았습니다.',
          ),
        );
        continue;
      }

      // 검색하는 사이 다른 곳에서 채워졌을 수 있어, 아직 비어 있을 때만 저장한다
      const saved = await this.prisma.setlist.updateMany({
        where: {
          id: songId,
          OR: [{ albumCoverUrl: null }, { albumCoverUrl: '' }],
        },
        data: { albumCoverUrl: url },
      });
      if (saved.count === 0) {
        items.push(
          emptyItem(
            songId,
            'skipped',
            '검색하는 사이 이미 커버가 채워져 건너뛰었습니다.',
          ),
        );
        continue;
      }

      items.push({
        songId: songId.toString(),
        status: 'filled',
        albumCoverUrl: url,
        trackName: picked.candidate.trackName || null,
        artistName: picked.candidate.artistName || null,
        collectionName: picked.candidate.collectionName || null,
        matched: picked.matched,
        message: null,
      });
    }

    return { items, stopped: null, retryAfterSeconds: null };
  }
}

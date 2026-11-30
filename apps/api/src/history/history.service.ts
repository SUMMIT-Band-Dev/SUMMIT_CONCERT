import {
  BadRequestException,
  BadGatewayException,
  ConflictException,
  GatewayTimeoutException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isPrismaErrorCode } from '../common/prisma-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RevalidationService } from '../revalidation/revalidation.service.js';
import {
  YoutubeApiKeyError,
  YoutubeQuotaExceededError,
  YoutubeTimeoutError,
} from '../youtube/youtube-search.client.js';
import {
  PLAYLIST_ALREADY_EXISTS_MESSAGE,
  PLAYLIST_API_KEY_MISSING_MESSAGE,
  PLAYLIST_API_KEY_REJECTED_MESSAGE,
  PLAYLIST_EMPTY_ON_YOUTUBE_MESSAGE,
  PLAYLIST_NOT_FOUND_MESSAGE,
  PLAYLIST_ORDER_MISMATCH_MESSAGE,
  PLAYLIST_QUOTA_MESSAGE,
  PLAYLIST_TIMEOUT_MESSAGE,
  PLAYLIST_UPSTREAM_MESSAGE,
  PLAYLIST_URL_INVALID_MESSAGE,
  PLAYLIST_VIDEOS_MAX,
} from './history.constants.js';
import { parsePlaylistId } from './playlist-id.js';
import {
  YOUTUBE_PLAYLIST_CLIENT,
  type PlaylistSnapshot,
  type YoutubePlaylistClient,
} from './youtube-playlist.client.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  CreatePlaylistDto,
  UpdatePlaylistDto,
} from './dto/history.dto.js';

export interface PlaylistVideoResponse {
  id: string;
  youtubeVideoId: string;
  title: string;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  position: number;
}

export interface PlaylistResponse {
  id: string;
  youtubePlaylistId: string;
  /** 유튜브에서 이 재생목록을 여는 주소(번호로 만든다) */
  youtubeUrl: string;
  title: string;
  thumbnailUrl: string | null;
  videoCount: number;
  syncedAt: string;
  updatedAt: string;
  /** 목록 조회에서는 null(개수만 보낸다), 상세·저장 응답에서는 영상 전체 */
  videos: PlaylistVideoResponse[] | null;
  /** 저장 결과에 덧붙일 안내(예: 영상이 많아 일부만 저장). 없으면 null */
  notice: string | null;
}

export interface SaveResponse<T> {
  data: T;
  /** 공개 사이트 캐시를 비웠는지. false면 저장은 됐지만 반영이 늦을 수 있다 */
  revalidated: boolean;
}

type PlaylistRow = Prisma.HistoryPlaylistGetPayload<object>;
type VideoRow = Prisma.HistoryVideoGetPayload<object>;
type Tx = Prisma.TransactionClient;

export function toYoutubeUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

function toVideoResponse(row: VideoRow): PlaylistVideoResponse {
  return {
    id: row.id.toString(),
    youtubeVideoId: row.youtubeVideoId,
    title: row.title,
    channelTitle: row.channelTitle,
    thumbnailUrl: row.thumbnailUrl,
    durationSeconds: row.durationSeconds,
    position: row.position,
  };
}

function toPlaylistResponse(
  row: PlaylistRow,
  videoCount: number,
  videos: VideoRow[] | null,
  notice: string | null = null,
): PlaylistResponse {
  return {
    id: row.id.toString(),
    youtubePlaylistId: row.youtubePlaylistId,
    youtubeUrl: toYoutubeUrl(row.youtubePlaylistId),
    title: row.title,
    thumbnailUrl: row.thumbnailUrl,
    videoCount,
    syncedAt: row.syncedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    videos: videos ? videos.map(toVideoResponse) : null,
    notice,
  };
}

function truncatedNotice(truncated: boolean): string | null {
  return truncated
    ? `영상이 ${PLAYLIST_VIDEOS_MAX}개를 넘어 앞의 ${PLAYLIST_VIDEOS_MAX}개만 저장했습니다.`
    : null;
}

/**
 * 과거 무대 보기(유튜브 재생목록) 관리.
 *
 * 등록·링크 변경·다시 불러오기는 유튜브 API를 호출해 재생목록과 영상 정보를 읽고, **저장한 뒤** 공개 사이트가 DB에서 읽게 한다.
 * 유튜브 호출은 DB 트랜잭션 **밖**에서 끝내고(트랜잭션을 쥔 채 외부 응답을 기다리지 않는다), 저장만 트랜잭션으로 묶는다.
 * 유튜브 호출이 실패하면 DB는 그대로다 — 기존 영상 목록이 사라지지 않는다.
 */
@Injectable()
export class HistoryService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(YOUTUBE_PLAYLIST_CLIENT)
    private readonly client: YoutubePlaylistClient | null,
    private readonly revalidation: RevalidationService,
  ) {}

  async list(): Promise<PlaylistResponse[]> {
    const rows = await this.prisma.historyPlaylist.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { videos: true } } },
    });
    return rows.map((row) => toPlaylistResponse(row, row._count.videos, null));
  }

  async findOne(id: bigint): Promise<PlaylistResponse> {
    const row = await this.prisma.historyPlaylist.findUnique({
      where: { id },
      include: { videos: { orderBy: { position: 'asc' } } },
    });
    if (!row) throw new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE);
    return toPlaylistResponse(row, row.videos.length, row.videos);
  }

  /** 링크를 받아 재생목록을 읽고 **맨 앞**에 추가한다(가장 최근 공연을 먼저 보여 주기 위해). */
  async create(
    dto: CreatePlaylistDto,
  ): Promise<SaveResponse<PlaylistResponse>> {
    const playlistId = this.parseOrThrow(dto.url);
    if (
      await this.prisma.historyPlaylist.findUnique({
        where: { youtubePlaylistId: playlistId },
        select: { id: true },
      })
    ) {
      throw new ConflictException(PLAYLIST_ALREADY_EXISTS_MESSAGE);
    }

    const snapshot = await this.load(playlistId);
    const top = await this.prisma.historyPlaylist.aggregate({
      _min: { sortOrder: true },
    });

    try {
      const created = await this.prisma.historyPlaylist.create({
        data: {
          youtubePlaylistId: playlistId,
          title: snapshot.title || '제목 없는 재생목록',
          thumbnailUrl: snapshot.thumbnailUrl,
          sortOrder: (top._min.sortOrder ?? 0) - 1,
          videos: { create: this.toVideoRows(snapshot) },
        },
        include: { videos: { orderBy: { position: 'asc' } } },
      });
      return this.saved(
        toPlaylistResponse(
          created,
          created.videos.length,
          created.videos,
          truncatedNotice(snapshot.truncated),
        ),
      );
    } catch (error) {
      // 같은 링크를 동시에 두 번 등록한 경우
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictException(PLAYLIST_ALREADY_EXISTS_MESSAGE);
      }
      throw error;
    }
  }

  /** 제목과 링크 수정. 링크가 **다른 재생목록**으로 바뀌면 영상을 새 재생목록 것으로 통째로 바꾼다. 제목은 직접 고친 값을 유지한다. */
  async update(
    id: bigint,
    dto: UpdatePlaylistDto,
  ): Promise<SaveResponse<PlaylistResponse>> {
    if (dto.title === undefined && dto.url === undefined) {
      throw new BadRequestException('수정할 내용을 입력해 주세요.');
    }
    const current = await this.prisma.historyPlaylist.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE);

    const data: Prisma.HistoryPlaylistUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;

    let snapshot: PlaylistSnapshot | null = null;
    if (dto.url !== undefined) {
      const nextId = this.parseOrThrow(dto.url);
      if (nextId !== current.youtubePlaylistId) {
        const duplicate = await this.prisma.historyPlaylist.findUnique({
          where: { youtubePlaylistId: nextId },
          select: { id: true },
        });
        if (duplicate)
          throw new ConflictException(PLAYLIST_ALREADY_EXISTS_MESSAGE);
        snapshot = await this.load(nextId);
        data.youtubePlaylistId = nextId;
        data.thumbnailUrl = snapshot.thumbnailUrl;
        data.syncedAt = new Date();
      }
    }

    return this.write(id, data, snapshot);
  }

  /** 같은 링크로 유튜브에서 다시 읽어 영상·썸네일을 갱신한다. 제목은 그대로 둔다. */
  async refresh(id: bigint): Promise<SaveResponse<PlaylistResponse>> {
    const current = await this.prisma.historyPlaylist.findUnique({
      where: { id },
    });
    if (!current) throw new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE);

    const snapshot = await this.load(current.youtubePlaylistId);
    return this.write(
      id,
      { thumbnailUrl: snapshot.thumbnailUrl, syncedAt: new Date() },
      snapshot,
    );
  }

  async remove(id: bigint): Promise<SaveResponse<{ id: string }>> {
    try {
      await this.prisma.historyPlaylist.delete({ where: { id } });
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025')) {
        throw new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE);
      }
      throw error;
    }
    return this.saved({ id: id.toString() });
  }

  /** 등록된 재생목록 id **전부**를 원하는 순서로 받아 순서를 다시 매긴다. 목록이 바뀐 상태면 거절한다. */
  async reorder(ids: bigint[]): Promise<SaveResponse<PlaylistResponse[]>> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.historyPlaylist.findMany({
        select: { id: true },
      });
      const existingIds = new Set(existing.map((row) => row.id.toString()));
      const requested = new Set(ids.map((value) => value.toString()));
      if (
        existingIds.size !== requested.size ||
        [...existingIds].some((value) => !requested.has(value))
      ) {
        throw new ConflictException(PLAYLIST_ORDER_MISMATCH_MESSAGE);
      }
      for (const [index, id] of ids.entries()) {
        await tx.historyPlaylist.update({
          where: { id },
          data: { sortOrder: index },
        });
      }
    });
    return this.saved(await this.list());
  }

  // ── 내부 ────────────────────────────────────────────────────────────────

  /** 수정·다시 불러오기 공통 저장. 영상이 있으면 통째로 바꾸고, 없으면 재생목록 행만 고친다. */
  private async write(
    id: bigint,
    data: Prisma.HistoryPlaylistUpdateInput,
    snapshot: PlaylistSnapshot | null,
  ): Promise<SaveResponse<PlaylistResponse>> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const updated = await tx.historyPlaylist.update({
          where: { id },
          data,
        });
        if (snapshot) await this.replaceVideos(tx, id, snapshot);
        return tx.historyPlaylist.findUniqueOrThrow({
          where: { id: updated.id },
          include: { videos: { orderBy: { position: 'asc' } } },
        });
      });
      return this.saved(
        toPlaylistResponse(
          row,
          row.videos.length,
          row.videos,
          snapshot ? truncatedNotice(snapshot.truncated) : null,
        ),
      );
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025')) {
        throw new NotFoundException(PLAYLIST_NOT_FOUND_MESSAGE);
      }
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictException(PLAYLIST_ALREADY_EXISTS_MESSAGE);
      }
      throw error;
    }
  }

  private async replaceVideos(
    tx: Tx,
    playlistId: bigint,
    snapshot: PlaylistSnapshot,
  ) {
    await tx.historyVideo.deleteMany({ where: { playlistId } });
    await tx.historyVideo.createMany({
      data: this.toVideoRows(snapshot).map((video) => ({
        ...video,
        playlistId,
      })),
    });
  }

  private toVideoRows(snapshot: PlaylistSnapshot) {
    return snapshot.videos.map((video, index) => ({
      youtubeVideoId: video.videoId,
      title: video.title,
      channelTitle: video.channelTitle,
      thumbnailUrl: video.thumbnailUrl,
      durationSeconds: video.durationSeconds,
      position: index,
    }));
  }

  private parseOrThrow(input: string): string {
    const playlistId = parsePlaylistId(input);
    if (!playlistId)
      throw new BadRequestException(PLAYLIST_URL_INVALID_MESSAGE);
    return playlistId;
  }

  /** 유튜브에서 읽는다. 실패 사유를 사용자가 조치할 수 있는 메시지로 바꾼다. */
  private async load(playlistId: string): Promise<PlaylistSnapshot> {
    if (!this.client) {
      throw new ServiceUnavailableException(PLAYLIST_API_KEY_MISSING_MESSAGE);
    }

    let snapshot: PlaylistSnapshot | null;
    try {
      snapshot = await this.client.fetchPlaylist(playlistId);
    } catch (error) {
      if (error instanceof YoutubeQuotaExceededError) {
        throw new ServiceUnavailableException(PLAYLIST_QUOTA_MESSAGE);
      }
      if (error instanceof YoutubeApiKeyError) {
        throw new ServiceUnavailableException(
          PLAYLIST_API_KEY_REJECTED_MESSAGE,
        );
      }
      if (error instanceof YoutubeTimeoutError) {
        throw new GatewayTimeoutException(PLAYLIST_TIMEOUT_MESSAGE);
      }
      throw new BadGatewayException(PLAYLIST_UPSTREAM_MESSAGE);
    }

    if (!snapshot || snapshot.videos.length === 0) {
      throw new BadRequestException(PLAYLIST_EMPTY_ON_YOUTUBE_MESSAGE);
    }
    return snapshot;
  }

  private async saved<T>(data: T): Promise<SaveResponse<T>> {
    return {
      data,
      revalidated: await this.revalidation.revalidate(['history']),
    };
  }
}

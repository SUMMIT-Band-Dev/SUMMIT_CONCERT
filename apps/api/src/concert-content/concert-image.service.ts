import { randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { isPrismaErrorCode } from '../common/prisma-error.js';
import { detectImageFormat } from '../storage/image-type.js';
import { detectVideoFormat } from '../storage/video-type.js';
import {
  STORAGE_CLIENT,
  StorageTimeoutError,
  type StorageClient,
} from '../storage/storage.client.js';
import {
  CARD_IMAGE_CACHE_CONTROL_SECONDS,
  CARD_IMAGE_REQUIRED_MESSAGE,
  CARD_IMAGE_UNSUPPORTED_MESSAGE,
  STORAGE_FAILED_MESSAGE,
  STORAGE_TIMEOUT_MESSAGE,
} from '../storage/storage.constants.js';
import { DAY_PATTERN } from '../teams/teams.constants.js';
import type { UploadedImageFile } from '../teams/card-image-upload.interceptor.js';
import { RevalidationService } from '../revalidation/revalidation.service.js';
import type { ContentTag } from '../revalidation/content-tags.js';
import {
  CONCERT_IMAGE_SLOTS,
  CONTENT_BASE_ROW_NOT_FOUND,
  PERFORMANCE_DAY_NOT_FOUND,
  POSTER_VIDEO_REQUIRED_MESSAGE,
  POSTER_VIDEO_UNSUPPORTED_MESSAGE,
  POSTER_VIDEO_UPLOAD_TIMEOUT_MS,
  TICKET_IMAGE_SIDES,
} from './concert-content.constants.js';
import {
  toConcertResponse,
  toPerformanceDayResponse,
  toTicketResponse,
} from './dto/content-response.js';

type ConcertSlot = (typeof CONCERT_IMAGE_SLOTS)[number];
type TicketSide = (typeof TICKET_IMAGE_SIDES)[number];
const CONCERT_COLUMNS: Record<ConcertSlot, 'posterImageUrl'> = {
  poster: 'posterImageUrl',
};

/** 형식 판별과 오류 문구. 이미지와 동영상이 같은 업로드 흐름(replace)을 쓰되 규칙만 갈아 끼운다 */
interface MediaRules {
  detect: (buffer: Buffer) => { mimeType: string; extension: string } | null;
  requiredMessage: string;
  unsupportedMessage: string;
  timeoutMs?: number;
}
const IMAGE_RULES: MediaRules = {
  detect: detectImageFormat,
  requiredMessage: CARD_IMAGE_REQUIRED_MESSAGE,
  unsupportedMessage: CARD_IMAGE_UNSUPPORTED_MESSAGE,
};
const VIDEO_RULES: MediaRules = {
  detect: detectVideoFormat,
  requiredMessage: POSTER_VIDEO_REQUIRED_MESSAGE,
  unsupportedMessage: POSTER_VIDEO_UNSUPPORTED_MESSAGE,
  timeoutMs: POSTER_VIDEO_UPLOAD_TIMEOUT_MS,
};
const TICKET_COLUMNS: Record<TicketSide, 'frontImageUrl' | 'backImageUrl'> = {
  front: 'frontImageUrl',
  back: 'backImageUrl',
};

@Injectable()
export class ConcertImageService {
  private readonly logger = new Logger(ConcertImageService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_CLIENT) private readonly storage: StorageClient,
    private readonly revalidation: RevalidationService,
  ) {}

  async replaceConcert(slot: string, file: UploadedImageFile | undefined) {
    if (!CONCERT_IMAGE_SLOTS.includes(slot as ConcertSlot))
      throw new BadRequestException('지원하지 않는 이미지 위치입니다.');
    const column = CONCERT_COLUMNS[slot as ConcertSlot];
    return this.replace(file, {
      prefix: `concert/${slot}`,
      tag: 'concert',
      notFound: CONTENT_BASE_ROW_NOT_FOUND,
      exists: async () => {
        const row = await this.prisma.concert.findUnique({
          where: { id: 1n },
          include: { venue: true },
        });
        return Boolean(row?.venue);
      },
      update: async (url) =>
        toConcertResponse(
          await this.prisma.concert.update({
            where: { id: 1n },
            data: { [column]: url },
            include: { venue: true },
          }),
        ),
      readUrl: async () =>
        (
          await this.prisma.concert.findUnique({
            where: { id: 1n },
            select: { [column]: true },
          })
        )?.[column],
    });
  }

  /** 포스터 동영상 교체. 이미지 포스터와 별개 컬럼이라 서로 영향을 주지 않는다 */
  async replacePosterVideo(file: UploadedImageFile | undefined) {
    return this.replace(
      file,
      {
        prefix: 'concert/poster-video',
        tag: 'concert',
        notFound: CONTENT_BASE_ROW_NOT_FOUND,
        exists: async () => {
          const row = await this.prisma.concert.findUnique({
            where: { id: 1n },
            include: { venue: true },
          });
          return Boolean(row?.venue);
        },
        update: async (url) =>
          toConcertResponse(
            await this.prisma.concert.update({
              where: { id: 1n },
              data: { posterVideoUrl: url },
              include: { venue: true },
            }),
          ),
        readUrl: async () =>
          (
            await this.prisma.concert.findUnique({
              where: { id: 1n },
              select: { posterVideoUrl: true },
            })
          )?.posterVideoUrl,
      },
      VIDEO_RULES,
    );
  }

  /** 공연 이미지(포스터) 삭제 — 주소만 비운다. 저장소의 옛 파일은 교체 때와 같이 남겨 둔다 */
  async removeConcertImage(slot: string) {
    if (!CONCERT_IMAGE_SLOTS.includes(slot as ConcertSlot))
      throw new BadRequestException('지원하지 않는 이미지 위치입니다.');
    const column = CONCERT_COLUMNS[slot as ConcertSlot];
    return this.clear('concert', CONTENT_BASE_ROW_NOT_FOUND, async () =>
      toConcertResponse(
        await this.prisma.concert.update({
          where: { id: 1n },
          data: { [column]: null },
          include: { venue: true },
        }),
      ),
    );
  }

  async removePosterVideo() {
    return this.clear('concert', CONTENT_BASE_ROW_NOT_FOUND, async () =>
      toConcertResponse(
        await this.prisma.concert.update({
          where: { id: 1n },
          data: { posterVideoUrl: null },
          include: { venue: true },
        }),
      ),
    );
  }

  async removeTimetable(dayKey: string) {
    if (!DAY_PATTERN.test(dayKey))
      throw new NotFoundException(PERFORMANCE_DAY_NOT_FOUND);
    return this.clear(
      'performance-days',
      PERFORMANCE_DAY_NOT_FOUND,
      async () => {
        const row = await this.prisma.performanceDay.update({
          where: { dayKey },
          data: { timetableImageUrl: null },
        });
        const teams = await this.prisma.lineUp.findMany({
          where: { day: dayKey },
          orderBy: [
            { performanceOrder: { sort: 'asc', nulls: 'last' } },
            { id: 'asc' },
          ],
          select: { teamName: true },
        });
        return toPerformanceDayResponse(
          row,
          teams.map((team) => team.teamName),
        );
      },
    );
  }

  async replaceTicket(side: string, file: UploadedImageFile | undefined) {
    if (!TICKET_IMAGE_SIDES.includes(side as TicketSide))
      throw new BadRequestException('지원하지 않는 이미지 위치입니다.');
    const column = TICKET_COLUMNS[side as TicketSide];
    return this.replace(file, {
      prefix: `concert/ticket/${side}`,
      tag: 'ticket',
      notFound: CONTENT_BASE_ROW_NOT_FOUND,
      exists: async () =>
        Boolean(
          await this.prisma.ticket.findUnique({
            where: { id: 1n },
            select: { id: true },
          }),
        ),
      update: async (url) =>
        toTicketResponse(
          await this.prisma.ticket.update({
            where: { id: 1n },
            data: { [column]: url },
          }),
        ),
      readUrl: async () =>
        (
          await this.prisma.ticket.findUnique({
            where: { id: 1n },
            select: { [column]: true },
          })
        )?.[column],
    });
  }

  async replaceTimetable(dayKey: string, file: UploadedImageFile | undefined) {
    if (!DAY_PATTERN.test(dayKey))
      throw new NotFoundException(PERFORMANCE_DAY_NOT_FOUND);
    return this.replace(file, {
      prefix: `concert/timetable/${dayKey}`,
      tag: 'performance-days',
      notFound: PERFORMANCE_DAY_NOT_FOUND,
      exists: async () =>
        Boolean(
          await this.prisma.performanceDay.findUnique({
            where: { dayKey },
            select: { id: true },
          }),
        ),
      update: async (url) => {
        const row = await this.prisma.performanceDay.update({
          where: { dayKey },
          data: { timetableImageUrl: url },
        });
        const teams = await this.prisma.lineUp.findMany({
          where: { day: dayKey },
          orderBy: [
            { performanceOrder: { sort: 'asc', nulls: 'last' } },
            { id: 'asc' },
          ],
          select: { teamName: true },
        });
        return toPerformanceDayResponse(
          row,
          teams.map((team) => team.teamName),
        );
      },
      readUrl: async () =>
        (
          await this.prisma.performanceDay.findUnique({
            where: { dayKey },
            select: { timetableImageUrl: true },
          })
        )?.timetableImageUrl,
    });
  }

  // 삭제는 DB 주소만 비운다(저장소 호출 없음). 행이 없으면 404, 성공하면 공개 사이트 캐시를 비운다.
  private async clear<T>(
    tag: ContentTag,
    notFound: string,
    update: () => Promise<T>,
  ) {
    let data: T;
    try {
      data = await update();
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025'))
        throw new NotFoundException(notFound);
      throw error;
    }
    return { data, revalidated: await this.revalidation.revalidate([tag]) };
  }

  // 외부 I/O 동안 트랜잭션·잠금을 잡지 않는다. 옛 객체는 교체 후에도 유지한다.
  private async replace<T>(
    file: UploadedImageFile | undefined,
    target: {
      prefix: string;
      tag: ContentTag;
      notFound: string;
      exists: () => Promise<boolean>;
      update: (url: string) => Promise<T>;
      readUrl: () => Promise<string | null | undefined>;
    },
    rules: MediaRules = IMAGE_RULES,
  ) {
    if (!file || file.size === 0)
      throw new BadRequestException(rules.requiredMessage);
    const format = rules.detect(file.buffer);
    if (!format) throw new BadRequestException(rules.unsupportedMessage);
    if (!(await target.exists())) throw new NotFoundException(target.notFound);
    const path = `${target.prefix}/${randomUUID()}.${format.extension}`;
    try {
      await this.storage.upload({
        path,
        body: file.buffer,
        contentType: format.mimeType,
        cacheControlSeconds: CARD_IMAGE_CACHE_CONTROL_SECONDS,
        timeoutMs: rules.timeoutMs,
      });
    } catch (error) {
      if (error instanceof StorageTimeoutError) {
        this.logger.error(
          `업로드 타임아웃 — 저장소에 객체가 남아 있을 수 있습니다: ${path}`,
        );
        throw new GatewayTimeoutException(STORAGE_TIMEOUT_MESSAGE);
      }
      throw new BadGatewayException(STORAGE_FAILED_MESSAGE);
    }
    const publicUrl = this.storage.getPublicUrl(path);
    let data: T;
    try {
      data = await target.update(publicUrl);
    } catch (error) {
      await this.compensate(error, target.readUrl, path, publicUrl);
      if (isPrismaErrorCode(error, 'P2025'))
        throw new NotFoundException(target.notFound);
      throw error;
    }
    return {
      data,
      revalidated: await this.revalidation.revalidate([target.tag]),
    };
  }

  private async compensate(
    error: unknown,
    readUrl: () => Promise<string | null | undefined>,
    path: string,
    publicUrl: string,
  ) {
    if (isPrismaErrorCode(error, 'P2025')) {
      await this.safeRemove(path);
      return;
    }
    let current: string | null | undefined;
    try {
      current = await readUrl();
    } catch {
      this.logger.error(
        `DB 반영 결과를 확인하지 못해 보상 삭제를 건너뜁니다. 고아일 수 있는 객체: ${path}`,
      );
      return;
    }
    if (current === publicUrl) {
      this.logger.warn(
        `DB 오류가 났지만 반영은 완료돼 있어 객체를 유지합니다: ${path}`,
      );
      return;
    }
    await this.safeRemove(path);
  }

  private async safeRemove(path: string) {
    try {
      await this.storage.remove([path]);
    } catch {
      this.logger.error(`보상 삭제에 실패했습니다. 고아 객체: ${path}`);
    }
  }
}

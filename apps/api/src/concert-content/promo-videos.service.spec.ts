import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RevalidationService } from '../revalidation/revalidation.service.js';
import { ConcertContentService } from './concert-content.service.js';
import { CONTENT_BASE_ROW_NOT_FOUND } from './concert-content.constants.js';

const updatedAt = new Date('2026-12-03T00:00:00Z');
const venue = { id: 1n, name: '공연장', address: '주소' };

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 1n,
    titleKo: '공연',
    titleEn: 'Concert',
    subtitle: null,
    startDate: updatedAt,
    endDate: updatedAt,
    showTime: '18시',
    posterImageUrl: null,
    posterVideoUrl: null,
    promoVideo1Url: null,
    promoVideo2Url: null,
    titleImageUrl: null,
    subtitleImageUrl: null,
    venueId: 1n,
    updatedAt,
    venue,
    ...overrides,
  };
}

function setup(found: unknown = row()) {
  const concert = {
    findUnique: vi.fn().mockResolvedValue(found),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) =>
      row(data),
    ),
  };
  const prisma = {
    concert,
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
      fn({ concert }),
    ),
  };
  const revalidate = vi.fn().mockResolvedValue(true);
  const service = new ConcertContentService(
    prisma as unknown as PrismaService,
    { revalidate } as unknown as RevalidationService,
  );
  return { service, concert, revalidate };
}

describe('ConcertContentService.updatePromoVideos', () => {
  it('두 링크를 저장하고 응답에 담아 돌려주며 공개 사이트 캐시를 비운다', async () => {
    const { service, concert, revalidate } = setup();

    const result = await service.updatePromoVideos({
      promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
      promoVideo2Url: 'https://youtu.be/bbbbbbbbbbb',
    });

    expect(concert.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 1n },
      data: {
        promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
        promoVideo2Url: 'https://youtu.be/bbbbbbbbbbb',
      },
      include: { venue: true },
    });
    expect(result).toMatchObject({
      revalidated: true,
      data: {
        promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
        promoVideo2Url: 'https://youtu.be/bbbbbbbbbbb',
      },
    });
    expect(revalidate).toHaveBeenCalledExactlyOnceWith(['concert']);
  });

  it('빈 문자열·null·보내지 않은 값은 NULL로 저장해 그 칸을 비운다', async () => {
    for (const dto of [
      { promoVideo1Url: '', promoVideo2Url: null },
      { promoVideo1Url: '   ' },
      {},
    ]) {
      const { service, concert } = setup(
        row({
          promoVideo1Url: 'https://youtu.be/old',
          promoVideo2Url: 'https://youtu.be/old2',
        }),
      );
      const result = await service.updatePromoVideos(dto);
      expect(concert.update.mock.calls[0][0].data).toEqual({
        promoVideo1Url: null,
        promoVideo2Url: null,
      });
      expect(result.data).toMatchObject({
        promoVideo1Url: null,
        promoVideo2Url: null,
      });
    }
  });

  it('한쪽만 바꿔도 다른 쪽은 보낸 값 그대로 저장한다(전체 교체)', async () => {
    const { service, concert } = setup();
    await service.updatePromoVideos({
      promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
      promoVideo2Url: null,
    });
    expect(concert.update.mock.calls[0][0].data).toEqual({
      promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
      promoVideo2Url: null,
    });
  });

  it('공연 기본 행이 없으면 404이고 저장도 재검증도 하지 않는다', async () => {
    const { service, concert, revalidate } = setup(null);
    await expect(
      service.updatePromoVideos({
        promoVideo1Url: 'https://youtu.be/aaaaaaaaaaa',
      }),
    ).rejects.toMatchObject({
      status: 404,
      message: CONTENT_BASE_ROW_NOT_FOUND,
    });
    expect(concert.update).not.toHaveBeenCalled();
    expect(revalidate).not.toHaveBeenCalled();
  });

  it('저장 중 행이 사라지면(P2025) 404로 바꾸고 재검증하지 않는다', async () => {
    const { service, concert, revalidate } = setup();
    concert.update.mockRejectedValueOnce(
      Object.assign(new Error('none'), { code: 'P2025' }),
    );
    await expect(service.updatePromoVideos({})).rejects.toMatchObject({
      status: 404,
    });
    expect(revalidate).not.toHaveBeenCalled();
  });
});

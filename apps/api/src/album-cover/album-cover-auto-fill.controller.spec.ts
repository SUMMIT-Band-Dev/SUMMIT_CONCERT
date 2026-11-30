import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { AlbumCoverAutoFillController } from './album-cover-auto-fill.controller.js';
import type { AlbumCoverAutoFillService } from './album-cover-auto-fill.service.js';
import { ALBUM_COVER_AUTO_FILL_MAX_SONGS } from './album-cover.constants.js';
import { AlbumCoverModule } from './album-cover.module.js';
import { AutoFillAlbumCoverDto } from './dto/auto-fill-album-cover.dto.js';

describe('AlbumCoverAutoFillController', () => {
  const proto = AlbumCoverAutoFillController.prototype as unknown as Record<
    string,
    object
  >;

  it('POST /album-cover/auto-fill 이고 200을 돌려주며 인증을 요구한다', () => {
    expect(
      Reflect.getMetadata(PATH_METADATA, AlbumCoverAutoFillController),
    ).toBe('album-cover');
    expect(Reflect.getMetadata(METHOD_METADATA, proto.autoFill)).toBe(
      RequestMethod.POST,
    );
    expect(Reflect.getMetadata(PATH_METADATA, proto.autoFill)).toBe(
      'auto-fill',
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, proto.autoFill)).toBe(200);
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, AlbumCoverAutoFillController),
    ).toBeUndefined();
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto.autoFill)).toBeUndefined();
  });

  it('곡 id를 서비스로 그대로 넘기고 결과를 돌려준다', async () => {
    const response = { items: [], stopped: null, retryAfterSeconds: null };
    const autoFill = vi.fn().mockResolvedValue(response);
    const controller = new AlbumCoverAutoFillController({
      autoFill,
    } as unknown as AlbumCoverAutoFillService);

    await expect(controller.autoFill({ songIds: ['1', '2'] })).resolves.toBe(
      response,
    );
    expect(autoFill).toHaveBeenCalledExactlyOnceWith(['1', '2']);
  });

  it('앨범 커버 모듈이 컨트롤러를 등록한다', () => {
    expect(Reflect.getMetadata('controllers', AlbumCoverModule)).toContain(
      AlbumCoverAutoFillController,
    );
  });
});

describe('AutoFillAlbumCoverDto', () => {
  async function errorsOf(value: unknown) {
    return validate(plainToInstance(AutoFillAlbumCoverDto, value));
  }

  it('숫자 문자열 곡 id 1~10개를 받는다', async () => {
    expect(await errorsOf({ songIds: ['1'] })).toHaveLength(0);
    const ten = Array.from(
      { length: ALBUM_COVER_AUTO_FILL_MAX_SONGS },
      (_, index) => String(index + 1),
    );
    expect(await errorsOf({ songIds: ten })).toHaveLength(0);
  });

  it.each([
    [{}],
    [{ songIds: [] }],
    [{ songIds: 'abc' }],
    [{ songIds: ['1', '1'] }],
    [{ songIds: ['abc'] }],
    [{ songIds: ['-1'] }],
    [{ songIds: [1] }],
    [
      {
        songIds: Array.from(
          { length: ALBUM_COVER_AUTO_FILL_MAX_SONGS + 1 },
          (_, index) => String(index + 1),
        ),
      },
    ],
  ])('올바르지 않은 요청을 거절한다: %j', async (body) => {
    expect((await errorsOf(body)).length).toBeGreaterThan(0);
  });
});

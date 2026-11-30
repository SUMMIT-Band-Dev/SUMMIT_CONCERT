import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { ArgumentMetadata } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AutoLinkYoutubeDto } from './auto-link-youtube.dto.js';
import { YOUTUBE_AUTO_LINK_MAX_SONGS } from '../youtube-search.constants.js';

// app.setup.ts의 전역 설정을 그대로 재현한다
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  stopAtFirstError: true,
});
const meta: ArgumentMetadata = { type: 'body', metatype: AutoLinkYoutubeDto };
const validate = (payload: unknown) => pipe.transform(payload, meta) as Promise<AutoLinkYoutubeDto>;

describe('AutoLinkYoutubeDto', () => {
  it('숫자 문자열 곡 id 목록을 받는다', async () => {
    await expect(validate({ songIds: ['1', '22', '333'] })).resolves.toMatchObject({ songIds: ['1', '22', '333'] });
  });

  it('상한 개수까지는 받고 넘으면 400이다', async () => {
    const ids = (count: number) => Array.from({ length: count }, (_, index) => String(index + 1));
    await expect(validate({ songIds: ids(YOUTUBE_AUTO_LINK_MAX_SONGS) })).resolves.toBeDefined();
    await expect(validate({ songIds: ids(YOUTUBE_AUTO_LINK_MAX_SONGS + 1) })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['빈 목록', { songIds: [] }],
    ['목록이 아님', { songIds: '1' }],
    ['목록 없음', {}],
    ['숫자가 아닌 id', { songIds: ['abc'] }],
    ['숫자 타입 id', { songIds: [1] }],
    ['중복 id', { songIds: ['1', '1'] }],
    ['선언되지 않은 필드', { songIds: ['1'], extra: true }],
  ])('%s은(는) 400이다', async (_name, payload) => {
    await expect(validate(payload)).rejects.toBeInstanceOf(BadRequestException);
  });
});

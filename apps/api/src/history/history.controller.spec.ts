import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { HistoryController } from './history.controller.js';
import type { HistoryService } from './history.service.js';
import { HistoryModule, createPlaylistClient } from './history.module.js';
import { HttpYoutubePlaylistClient } from './youtube-playlist.client.js';

const proto = HistoryController.prototype as unknown as Record<string, object>;

describe('HistoryController — 라우트와 인증', () => {
  it('history/playlists 아래에 있고 @Public()이 없다(전역 Guard가 인증을 요구한다)', () => {
    expect(Reflect.getMetadata(PATH_METADATA, HistoryController)).toBe(
      'history/playlists',
    );
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, HistoryController),
    ).toBeUndefined();
    for (const name of [
      'list',
      'create',
      'reorder',
      'findOne',
      'update',
      'refresh',
      'remove',
    ])
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto[name])).toBeUndefined();
  });

  it.each([
    ['list', RequestMethod.GET, '/'],
    ['create', RequestMethod.POST, '/'],
    ['reorder', RequestMethod.PUT, 'order'],
    ['findOne', RequestMethod.GET, ':id'],
    ['update', RequestMethod.PATCH, ':id'],
    ['refresh', RequestMethod.POST, ':id/refresh'],
    ['remove', RequestMethod.DELETE, ':id'],
  ])('%s의 메서드와 경로가 맞다', (name, method, path) => {
    expect(Reflect.getMetadata(METHOD_METADATA, proto[name])).toBe(method);
    expect(Reflect.getMetadata(PATH_METADATA, proto[name])).toBe(path);
  });

  it('다시 불러오기는 새 리소스를 만들지 않으므로 200을 돌려준다', () => {
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, proto.refresh)).toBe(200);
  });
});

describe('HistoryController — 서비스 위임', () => {
  it('입력을 그대로 서비스로 넘기고 순서 id는 BigInt로 바꾼다', async () => {
    const service = {
      list: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      reorder: vi.fn(),
      findOne: vi.fn(),
      update: vi.fn(),
      refresh: vi.fn(),
      remove: vi.fn(),
    };
    const controller = new HistoryController(
      service as unknown as HistoryService,
    );

    await controller.list();
    await controller.create({ url: 'u' });
    await controller.reorder({ ids: ['3', '1'] });
    await controller.findOne(1n);
    await controller.update(1n, { title: 't' });
    await controller.refresh(1n);
    await controller.remove(1n);

    expect(service.create).toHaveBeenCalledWith({ url: 'u' });
    expect(service.reorder).toHaveBeenCalledWith([3n, 1n]);
    expect(service.update).toHaveBeenCalledWith(1n, { title: 't' });
    expect(service.refresh).toHaveBeenCalledWith(1n);
    expect(service.remove).toHaveBeenCalledWith(1n);
  });
});

describe('HistoryModule — 키 설정', () => {
  const config = (value: unknown) =>
    ({
      get: (key: string) =>
        key === 'YOUTUBE_BATCH_API_KEY' ? value : undefined,
    }) as unknown as ConfigService;

  it('키가 충분히 길면 클라이언트를 만들고, 없거나 짧으면 null(서버는 그대로 기동)', () => {
    expect(createPlaylistClient(config('x'.repeat(39)))).toBeInstanceOf(
      HttpYoutubePlaylistClient,
    );
    expect(
      createPlaylistClient(config('  ' + 'x'.repeat(39) + '  ')),
    ).toBeInstanceOf(HttpYoutubePlaylistClient);
    for (const value of [undefined, '', '   ', 'short', 123])
      expect(createPlaylistClient(config(value))).toBeNull();
  });

  it('컨트롤러를 등록하고 재검증 모듈을 들인다', () => {
    expect(Reflect.getMetadata('controllers', HistoryModule)).toEqual([
      HistoryController,
    ]);
  });
});

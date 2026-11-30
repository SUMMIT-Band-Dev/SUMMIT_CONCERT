import 'reflect-metadata';
import {
  HTTP_CODE_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../auth/public.decorator.js';
import { YoutubeAutoLinkController } from './youtube-auto-link.controller.js';
import type { YoutubeAutoLinkService } from './youtube-auto-link.service.js';

describe('유튜브 자동 연결 컨트롤러', () => {
  it('POST /youtube/auto-link이고 200을 돌려준다', () => {
    expect(Reflect.getMetadata(PATH_METADATA, YoutubeAutoLinkController)).toBe('youtube');
    expect(Reflect.getMetadata(PATH_METADATA, YoutubeAutoLinkController.prototype.autoLink)).toBe('auto-link');
    expect(Reflect.getMetadata(METHOD_METADATA, YoutubeAutoLinkController.prototype.autoLink)).toBe(RequestMethod.POST);
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, YoutubeAutoLinkController.prototype.autoLink)).toBe(200);
  });

  // 전역 APP_GUARD는 @Public()이 붙은 곳만 열어 준다. 외부 검색 쿼터를 쓰는 라우트라 더욱 열리면 안 된다.
  it('클래스·핸들러에 @Public()이 붙어 있지 않다', () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, YoutubeAutoLinkController)).toBeUndefined();
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, YoutubeAutoLinkController.prototype.autoLink)).toBeUndefined();
  });

  it('요청의 곡 id 목록을 서비스에 그대로 넘기고 결과를 돌려준다', async () => {
    const response = { items: [], stopped: null };
    const autoLink = vi.fn().mockResolvedValue(response);
    const controller = new YoutubeAutoLinkController({ autoLink } as unknown as YoutubeAutoLinkService);

    await expect(controller.autoLink({ songIds: ['1', '2'] })).resolves.toBe(response);
    expect(autoLink).toHaveBeenCalledExactlyOnceWith(['1', '2']);
  });
});

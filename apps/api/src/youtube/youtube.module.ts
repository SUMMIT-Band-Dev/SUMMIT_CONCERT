import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { YoutubeUrlController } from './youtube-url.controller.js';
import { YoutubeUrlService } from './youtube-url.service.js';
import { YoutubeAutoLinkController } from './youtube-auto-link.controller.js';
import { YoutubeAutoLinkService } from './youtube-auto-link.service.js';
import {
  HttpYoutubeSearchClient,
  YOUTUBE_SEARCH_CLIENT,
} from './youtube-search.client.js';
import {
  MIN_YOUTUBE_API_KEY_LENGTH,
  YOUTUBE_BATCH_API_KEY_ENV,
} from './youtube-search.constants.js';

/**
 * 유튜브 URL 관리(F025)와 자동 연결.
 *
 * 후보 정리는 독립 스크립트에서만 실행한다. 자동 연결은 외부 검색 API를 쓰는 유일한 곳이다.
 */
@Module({
  controllers: [YoutubeUrlController, YoutubeAutoLinkController],
  providers: [
    YoutubeUrlService,
    YoutubeAutoLinkService,
    {
      provide: YOUTUBE_SEARCH_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createSearchClient(config),
    },
  ],
})
export class YoutubeModule {}

/**
 * 검색 클라이언트를 만든다. **키가 없거나 이상하면 기동을 실패시키지 않고 null을 돌려준다.**
 *
 * 이 키는 자동 연결에만 필요하고, 키 때문에 관리자 API 전체가 멈추면 안 된다.
 * 서비스가 null이면 자동 연결을 요청받을 때 503으로 이유를 알려 준다.
 * 값은 어디에도 출력하지 않는다 — 길이만 본다.
 */
export function createSearchClient(config: ConfigService): HttpYoutubeSearchClient | null {
  const raw = config.get<string>(YOUTUBE_BATCH_API_KEY_ENV);
  const key = typeof raw === 'string' ? raw.trim() : '';
  return key.length >= MIN_YOUTUBE_API_KEY_LENGTH ? new HttpYoutubeSearchClient(key) : null;
}

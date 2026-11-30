import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RevalidationModule } from '../revalidation/revalidation.module.js';
import {
  MIN_YOUTUBE_API_KEY_LENGTH,
  YOUTUBE_BATCH_API_KEY_ENV,
} from '../youtube/youtube-search.constants.js';
import { HistoryController } from './history.controller.js';
import { HistoryService } from './history.service.js';
import {
  HttpYoutubePlaylistClient,
  YOUTUBE_PLAYLIST_CLIENT,
} from './youtube-playlist.client.js';

/**
 * 과거 무대 보기(유튜브 재생목록).
 *
 * 유튜브 API 키는 자동 연결과 같은 `YOUTUBE_BATCH_API_KEY`를 쓴다. **키가 없어도 서버는 기동한다** —
 * 재생목록을 읽는 요청에서만 503으로 이유를 알려 준다(자동 연결 모듈과 같은 방침).
 */
@Module({
  imports: [RevalidationModule],
  controllers: [HistoryController],
  providers: [
    HistoryService,
    {
      provide: YOUTUBE_PLAYLIST_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => createPlaylistClient(config),
    },
  ],
})
export class HistoryModule {}

/** 키가 없거나 이상하면 기동을 실패시키지 않고 null을 돌려준다. 값은 어디에도 출력하지 않는다 — 길이만 본다. */
export function createPlaylistClient(
  config: ConfigService,
): HttpYoutubePlaylistClient | null {
  const raw = config.get<string>(YOUTUBE_BATCH_API_KEY_ENV);
  const key = typeof raw === 'string' ? raw.trim() : '';
  return key.length >= MIN_YOUTUBE_API_KEY_LENGTH
    ? new HttpYoutubePlaylistClient(key)
    : null;
}

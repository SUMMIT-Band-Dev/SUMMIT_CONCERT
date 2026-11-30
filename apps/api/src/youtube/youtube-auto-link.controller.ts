import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  YoutubeAutoLinkService,
  type AutoLinkResponse,
} from './youtube-auto-link.service.js';
import { AutoLinkYoutubeDto } from './dto/auto-link-youtube.dto.js';

/**
 * 유튜브 자동 연결 (미연결 곡을 검색해 일괄 연결).
 *
 * `POST /youtube/auto-link`는 "곡 id 목록을 받아 처리한다"는 동작이라 `POST`이고, 새 리소스를 만들지 않으므로
 * 201이 아니라 200을 돌려준다. `@Public()`을 붙이지 않는다 — 전역 `GlobalGuard`가 인증을 요구한다.
 */
@Controller('youtube')
export class YoutubeAutoLinkController {
  constructor(private readonly autoLinkService: YoutubeAutoLinkService) {}

  @Post('auto-link')
  @HttpCode(HttpStatus.OK)
  autoLink(@Body() dto: AutoLinkYoutubeDto): Promise<AutoLinkResponse> {
    return this.autoLinkService.autoLink(dto.songIds);
  }
}

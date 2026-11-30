import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  AlbumCoverAutoFillService,
  type AutoFillResponse,
} from './album-cover-auto-fill.service.js';
import { AutoFillAlbumCoverDto } from './dto/auto-fill-album-cover.dto.js';

/**
 * 앨범 커버 자동 채우기 (커버가 없는 곡을 검색해 일괄 반영).
 *
 * `POST /album-cover/auto-fill`은 "곡 id 목록을 받아 처리한다"는 동작이라 `POST`이고, 새 리소스를 만들지 않으므로
 * 201이 아니라 200을 돌려준다. 호출 상한(분당 15회)에 걸려도 오류가 아니라 **200 + `stopped`**로 알린다 —
 * 그때까지 처리한 곡의 결과를 함께 돌려줘야 하기 때문이다.
 * `@Public()`을 붙이지 않는다 — 전역 `GlobalGuard`가 인증을 요구한다.
 */
@Controller('album-cover')
export class AlbumCoverAutoFillController {
  constructor(private readonly autoFillService: AlbumCoverAutoFillService) {}

  @Post('auto-fill')
  @HttpCode(HttpStatus.OK)
  autoFill(@Body() dto: AutoFillAlbumCoverDto): Promise<AutoFillResponse> {
    return this.autoFillService.autoFill(dto.songIds);
  }
}

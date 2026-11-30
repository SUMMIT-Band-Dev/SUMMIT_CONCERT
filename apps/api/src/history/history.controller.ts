import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ParseBigIntPipe } from '../common/parse-bigint.pipe.js';
import {
  CreatePlaylistDto,
  ReorderPlaylistsDto,
  UpdatePlaylistDto,
} from './dto/history.dto.js';
import {
  HistoryService,
  type PlaylistResponse,
  type SaveResponse,
} from './history.service.js';

/**
 * 과거 무대 보기 재생목록 관리.
 *
 * `@Public()`을 붙이지 않는다 — 전역 Guard가 인증을 요구한다. 공개 사이트는 이 API가 아니라 DB를 직접 읽는다.
 * `PUT order`는 고정 경로라 `:id`를 쓰는 라우트(GET·PATCH·DELETE)와 메서드가 달라 충돌하지 않는다.
 */
@Controller('history/playlists')
export class HistoryController {
  constructor(private readonly history: HistoryService) {}

  @Get()
  list(): Promise<PlaylistResponse[]> {
    return this.history.list();
  }

  @Post()
  create(
    @Body() dto: CreatePlaylistDto,
  ): Promise<SaveResponse<PlaylistResponse>> {
    return this.history.create(dto);
  }

  @Put('order')
  reorder(
    @Body() dto: ReorderPlaylistsDto,
  ): Promise<SaveResponse<PlaylistResponse[]>> {
    return this.history.reorder(dto.ids.map((id) => BigInt(id)));
  }

  @Get(':id')
  findOne(@Param('id', ParseBigIntPipe) id: bigint): Promise<PlaylistResponse> {
    return this.history.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseBigIntPipe) id: bigint,
    @Body() dto: UpdatePlaylistDto,
  ): Promise<SaveResponse<PlaylistResponse>> {
    return this.history.update(id, dto);
  }

  /** 같은 링크로 유튜브에서 다시 읽는다. 새 리소스를 만들지 않으므로 200이다. */
  @Post(':id/refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Param('id', ParseBigIntPipe) id: bigint,
  ): Promise<SaveResponse<PlaylistResponse>> {
    return this.history.refresh(id);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseBigIntPipe) id: bigint,
  ): Promise<SaveResponse<{ id: string }>> {
    return this.history.remove(id);
  }
}

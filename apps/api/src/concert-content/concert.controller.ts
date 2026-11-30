import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConcertContentService } from './concert-content.service.js';
import {
  UpdateConcertDto,
  UpdatePromoVideosDto,
} from './dto/update-concert-content.dto.js';

import { ConcertImageService } from './concert-image.service.js';
import { ConcertImageUploadInterceptor } from './concert-image-upload.interceptor.js';
import { ConcertVideoUploadInterceptor } from './concert-video-upload.interceptor.js';
import type { UploadedImageFile } from '../teams/card-image-upload.interceptor.js';

@Controller('concert')
export class ConcertController {
  constructor(
    private readonly content: ConcertContentService,
    private readonly images: ConcertImageService,
  ) {}

  @Get()
  find() {
    return this.content.getConcert();
  }

  @Put()
  update(@Body() dto: UpdateConcertDto) {
    return this.content.updateConcert(dto);
  }
  // 홍보 영상 링크 2개. 'images/:slot'과 경로가 겹치지 않는다.
  @Put('promo-videos')
  updatePromoVideos(@Body() dto: UpdatePromoVideosDto) {
    return this.content.updatePromoVideos(dto);
  }

  @Put('images/:slot')
  @UseInterceptors(ConcertImageUploadInterceptor)
  replaceImage(
    @Param('slot') slot: string,
    @UploadedFile() file: UploadedImageFile | undefined,
  ) {
    return this.images.replaceConcert(slot, file);
  }

  @Delete('images/:slot')
  removeImage(@Param('slot') slot: string) {
    return this.images.removeConcertImage(slot);
  }

  // 포스터 동영상: 이미지와 별개 컬럼. 홈이 동영상을 자동 재생하고, 없거나 재생되지 않으면 이미지를 보여 준다
  @Put('poster-video')
  @UseInterceptors(ConcertVideoUploadInterceptor)
  replacePosterVideo(@UploadedFile() file: UploadedImageFile | undefined) {
    return this.images.replacePosterVideo(file);
  }

  @Delete('poster-video')
  removePosterVideo() {
    return this.images.removePosterVideo();
  }
}

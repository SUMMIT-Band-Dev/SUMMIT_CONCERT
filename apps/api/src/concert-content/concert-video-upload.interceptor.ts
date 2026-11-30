import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import multer from 'multer';
import { toUploadException } from '../teams/card-image-upload.interceptor.js';
import { CARD_IMAGE_FIELD_NAME } from '../storage/storage.constants.js';
import {
  POSTER_VIDEO_MAX_BYTES,
  POSTER_VIDEO_TOO_LARGE_MESSAGE,
} from './concert-content.constants.js';

/**
 * 포스터 동영상 업로드 파서. `ConcertImageUploadInterceptor`와 같은 구조이고 용량 상한만 다르다.
 * 파일 하나만, 다른 필드 없이 받는다(`parts: 1`).
 */
@Injectable()
export class ConcertVideoUploadInterceptor implements NestInterceptor {
  private readonly parse = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: POSTER_VIDEO_MAX_BYTES,
      files: 1,
      parts: 1,
      fields: 0,
      fieldSize: 1024,
    },
  }).single(CARD_IMAGE_FIELD_NAME);

  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    return new Promise((resolve, reject) => {
      this.parse(http.getRequest(), http.getResponse(), (error?: unknown) => {
        if (error) {
          reject(toUploadException(error, POSTER_VIDEO_TOO_LARGE_MESSAGE));
          return;
        }
        resolve(next.handle());
      });
    });
  }
}

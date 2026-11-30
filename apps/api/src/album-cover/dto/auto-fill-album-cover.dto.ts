import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsString,
  Matches,
} from 'class-validator';
import { ALBUM_COVER_AUTO_FILL_MAX_SONGS } from '../album-cover.constants.js';

/** 앨범 커버 자동 채우기 요청. 채울 곡 id를 숫자 문자열 배열로 받는다(한 번에 `ALBUM_COVER_AUTO_FILL_MAX_SONGS`곡까지). */
export class AutoFillAlbumCoverDto {
  @Matches(/^\d+$/, {
    each: true,
    message: '곡 id는 숫자 문자열이어야 합니다.',
  })
  @IsString({ each: true, message: '곡 id는 숫자 문자열이어야 합니다.' })
  @ArrayUnique({ message: '중복된 곡 id가 있습니다.' })
  @ArrayMaxSize(ALBUM_COVER_AUTO_FILL_MAX_SONGS, {
    message: `한 번에 자동으로 채울 수 있는 곡은 ${ALBUM_COVER_AUTO_FILL_MAX_SONGS}개까지입니다.`,
  })
  @ArrayNotEmpty({ message: '자동으로 채울 곡을 지정해 주세요.' })
  @IsArray({ message: '자동으로 채울 곡 목록이 올바르지 않습니다.' })
  songIds: string[];
}

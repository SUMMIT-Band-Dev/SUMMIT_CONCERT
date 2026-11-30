import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsString,
  Matches,
} from 'class-validator';
import { REORDER_MAX_SONGS } from '../songs.constants.js';

/** 팀 전체 곡 id를 원하는 순서의 숫자 문자열 배열로 받는다. */
export class ReorderSongsDto {
  @Matches(/^\d+$/, {
    each: true,
    message: '곡 id는 숫자 문자열이어야 합니다.',
  })
  @IsString({ each: true, message: '곡 id는 숫자 문자열이어야 합니다.' })
  @ArrayMaxSize(REORDER_MAX_SONGS, {
    message: `한 번에 재정렬할 수 있는 곡은 ${REORDER_MAX_SONGS}개까지입니다.`,
  })
  @ArrayNotEmpty({ message: '재정렬할 곡을 지정해 주세요.' })
  @IsArray({ message: '재정렬할 곡 목록이 올바르지 않습니다.' })
  songIds: string[];
}

import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsString,
  Matches,
} from 'class-validator';
import { YOUTUBE_AUTO_LINK_MAX_SONGS } from '../youtube-search.constants.js';

/**
 * 유튜브 자동 연결 요청. 연결할 곡 id를 숫자 문자열 배열로 받는다.
 *
 * 한 번에 `YOUTUBE_AUTO_LINK_MAX_SONGS`곡까지만 받는다 — 곡마다 외부 검색을 하므로 요청 하나가
 * 오래 붙잡히지 않게 하려는 것이고, 어드민이 이보다 작게 나눠서 보내며 진행 상황을 보여 준다.
 */
export class AutoLinkYoutubeDto {
  @Matches(/^\d+$/, {
    each: true,
    message: '곡 id는 숫자 문자열이어야 합니다.',
  })
  @IsString({ each: true, message: '곡 id는 숫자 문자열이어야 합니다.' })
  @ArrayUnique({ message: '중복된 곡 id가 있습니다.' })
  @ArrayMaxSize(YOUTUBE_AUTO_LINK_MAX_SONGS, {
    message: `한 번에 자동 연결할 수 있는 곡은 ${YOUTUBE_AUTO_LINK_MAX_SONGS}개까지입니다.`,
  })
  @ArrayNotEmpty({ message: '자동 연결할 곡을 지정해 주세요.' })
  @IsArray({ message: '자동 연결할 곡 목록이 올바르지 않습니다.' })
  songIds: string[];
}

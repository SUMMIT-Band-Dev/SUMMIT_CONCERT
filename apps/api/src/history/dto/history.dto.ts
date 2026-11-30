import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { TrimString } from '../../common/trim.transform.js';
import {
  PLAYLIST_TITLE_MAX_LENGTH,
  PLAYLIST_URL_MAX_LENGTH,
} from '../history.constants.js';

const URL_LENGTH_MESSAGE = `재생목록 링크는 ${PLAYLIST_URL_MAX_LENGTH}자 이하로 입력해 주세요.`;

/** 재생목록 등록. 링크(또는 재생목록 번호) 하나만 받는다 — 제목·영상은 유튜브에서 읽어 온다. */
export class CreatePlaylistDto {
  @MaxLength(PLAYLIST_URL_MAX_LENGTH, { message: URL_LENGTH_MESSAGE })
  @Length(1, PLAYLIST_URL_MAX_LENGTH, {
    message: '재생목록 링크를 입력해 주세요.',
  })
  @IsString({ message: '재생목록 링크를 문자열로 입력해 주세요.' })
  @TrimString()
  url: string;
}

/** 재생목록 수정. 제목과 링크 중 보낸 것만 바꾼다. 링크가 바뀌면 새 재생목록의 영상으로 통째로 바뀐다. */
export class UpdatePlaylistDto {
  @IsOptional()
  @Length(1, PLAYLIST_TITLE_MAX_LENGTH, {
    message: `재생목록 이름은 1~${PLAYLIST_TITLE_MAX_LENGTH}자로 입력해 주세요.`,
  })
  @IsString({ message: '재생목록 이름을 문자열로 입력해 주세요.' })
  @TrimString()
  title?: string;

  @IsOptional()
  @MaxLength(PLAYLIST_URL_MAX_LENGTH, { message: URL_LENGTH_MESSAGE })
  @Length(1, PLAYLIST_URL_MAX_LENGTH, {
    message: '재생목록 링크를 입력해 주세요.',
  })
  @IsString({ message: '재생목록 링크를 문자열로 입력해 주세요.' })
  @TrimString()
  url?: string;
}

/** 순서 변경. 현재 등록된 재생목록 id를 **전부** 원하는 순서대로 보낸다. */
export class ReorderPlaylistsDto {
  @Matches(/^\d+$/, {
    each: true,
    message: '재생목록 id는 숫자 문자열이어야 합니다.',
  })
  @IsString({ each: true, message: '재생목록 id는 숫자 문자열이어야 합니다.' })
  @ArrayUnique({ message: '중복된 재생목록 id가 있습니다.' })
  @ArrayNotEmpty({ message: '정렬할 재생목록을 지정해 주세요.' })
  @IsArray({ message: '재생목록 id 목록이 올바르지 않습니다.' })
  ids: string[];
}

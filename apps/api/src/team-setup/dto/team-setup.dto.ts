import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TrimString } from '../../common/trim.transform.js';
import {
  SINGER_MAX_LENGTH,
  SINGER_REQUIRED_MESSAGE,
  SONG_TITLE_MAX_LENGTH,
  SONG_TITLE_REQUIRED_MESSAGE,
} from '../../songs/songs.constants.js';
import {
  TEAM_NAME_MAX_LENGTH,
  TEAM_NAME_REQUIRED_MESSAGE,
} from '../../teams/teams.constants.js';
import {
  TEAM_SETUP_MAX_DAYS,
  TEAM_SETUP_MAX_EXPECTED_IDS,
  TEAM_SETUP_MAX_SLOTS,
  TEAM_SETUP_MAX_TEAMS_PER_DAY,
} from '../team-setup.constants.js';

export class TeamSetupSongDto {
  @MaxLength(SINGER_MAX_LENGTH, {
    message: `가수는 ${SINGER_MAX_LENGTH}자를 넘을 수 없습니다.`,
  })
  @IsString({ message: SINGER_REQUIRED_MESSAGE })
  @IsNotEmpty({ message: SINGER_REQUIRED_MESSAGE })
  @TrimString()
  singer: string;

  @MaxLength(SONG_TITLE_MAX_LENGTH, {
    message: `곡 제목은 ${SONG_TITLE_MAX_LENGTH}자를 넘을 수 없습니다.`,
  })
  @IsString({ message: SONG_TITLE_REQUIRED_MESSAGE })
  @IsNotEmpty({ message: SONG_TITLE_REQUIRED_MESSAGE })
  @TrimString()
  title: string;
}

export class TeamSetupTeamDto {
  @MaxLength(TEAM_NAME_MAX_LENGTH, {
    message: `팀명은 ${TEAM_NAME_MAX_LENGTH}자를 넘을 수 없습니다.`,
  })
  @IsString({ message: TEAM_NAME_REQUIRED_MESSAGE })
  @IsNotEmpty({ message: TEAM_NAME_REQUIRED_MESSAGE })
  @TrimString()
  teamName: string;

  @Max(TEAM_SETUP_MAX_SLOTS)
  @Min(1)
  @IsInt()
  slotCount: number;

  @IsArray()
  @ArrayMaxSize(TEAM_SETUP_MAX_SLOTS)
  @ValidateNested({ each: true })
  @Type(() => TeamSetupSongDto)
  songs: TeamSetupSongDto[];
}

export class TeamSetupDayDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(TEAM_SETUP_MAX_TEAMS_PER_DAY)
  @ValidateNested({ each: true })
  @Type(() => TeamSetupTeamDto)
  teams: TeamSetupTeamDto[];
}

export class TeamSetupRequestDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(TEAM_SETUP_MAX_DAYS)
  @ValidateNested({ each: true })
  @Type(() => TeamSetupDayDto)
  days: TeamSetupDayDto[];
}

export class ApplyTeamSetupDto extends TeamSetupRequestDto {
  @IsArray()
  @ArrayMaxSize(TEAM_SETUP_MAX_EXPECTED_IDS)
  @IsString({ each: true })
  @Matches(/^\d+$/, { each: true })
  expectedDeleteTeamIds: string[];

  @IsArray()
  @ArrayMaxSize(TEAM_SETUP_MAX_EXPECTED_IDS)
  @IsString({ each: true })
  @Matches(/^\d+$/, { each: true })
  expectedDeleteSongIds: string[];
}

import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { createValidationPipe } from '../../app.setup.js';
import {
  SINGER_MAX_LENGTH,
  SONG_TITLE_MAX_LENGTH,
} from '../../songs/songs.constants.js';
import { TEAM_NAME_MAX_LENGTH } from '../../teams/teams.constants.js';
import {
  TEAM_SETUP_MAX_DAYS,
  TEAM_SETUP_MAX_EXPECTED_IDS,
  TEAM_SETUP_MAX_TEAMS_PER_DAY,
} from '../team-setup.constants.js';
import { ApplyTeamSetupDto, TeamSetupRequestDto } from './team-setup.dto.js';

const song = { singer: '가수', title: '곡' };
const team = { teamName: '팀', slotCount: 4, songs: [song] };
const request = { days: [{ teams: [team] }] };
const apply = {
  ...request,
  expectedDeleteTeamIds: [],
  expectedDeleteSongIds: [],
};
const withTeam = (value: unknown) => ({ days: [{ teams: [value] }] });
const validate = (body: unknown, metatype = TeamSetupRequestDto) =>
  createValidationPipe().transform(body, { type: 'body', metatype });

describe('팀 세팅 DTO — 실제 전역 검증 파이프', () => {
  it('정상 요청과 빈 곡·기대 삭제 배열을 허용하고 중첩 문자열을 trim한다', async () => {
    await expect(validate(apply, ApplyTeamSetupDto)).resolves.toEqual(apply);
    await expect(validate(withTeam({ ...team, songs: [] }))).resolves.toEqual(
      withTeam({ ...team, songs: [] }),
    );
    const result = (await validate(
      withTeam({
        ...team,
        teamName: '  팀  ',
        songs: [{ singer: ' 가수 ', title: ' 곡 ' }],
      }),
    )) as TeamSetupRequestDto;
    expect(result.days[0].teams[0]).toEqual(team);
  });
  it.each([
    ['빈 일차', { days: [] }],
    ['팀이 없는 일차', { days: [{ teams: [] }] }],
    [
      '일차 상한 초과',
      {
        days: Array.from({ length: TEAM_SETUP_MAX_DAYS + 1 }, () => ({
          teams: [team],
        })),
      },
    ],
    [
      '팀 상한 초과',
      {
        days: [
          {
            teams: Array.from(
              { length: TEAM_SETUP_MAX_TEAMS_PER_DAY + 1 },
              () => team,
            ),
          },
        ],
      },
    ],
    ['빈 팀명', withTeam({ ...team, teamName: '  ' })],
    [
      '긴 팀명',
      withTeam({ ...team, teamName: '가'.repeat(TEAM_NAME_MAX_LENGTH + 1) }),
    ],
    ['slotCount 0', withTeam({ ...team, slotCount: 0 })],
    ['slotCount 13', withTeam({ ...team, slotCount: 13 })],
    ['slotCount 소수', withTeam({ ...team, slotCount: 1.5 })],
    ['slotCount 문자열', withTeam({ ...team, slotCount: '4' })],
    [
      '13곡',
      withTeam({ ...team, songs: Array.from({ length: 13 }, () => song) }),
    ],
    ['빈 가수', withTeam({ ...team, songs: [{ ...song, singer: ' ' }] })],
    ['빈 제목', withTeam({ ...team, songs: [{ ...song, title: ' ' }] })],
    [
      '긴 가수',
      withTeam({
        ...team,
        songs: [{ ...song, singer: '가'.repeat(SINGER_MAX_LENGTH + 1) }],
      }),
    ],
    [
      '긴 제목',
      withTeam({
        ...team,
        songs: [{ ...song, title: '가'.repeat(SONG_TITLE_MAX_LENGTH + 1) }],
      }),
    ],
    ['최상위 미선언 필드', { ...request, extra: true }],
    ['팀 미선언 필드', withTeam({ ...team, performanceOrder: 1 })],
    [
      '곡 미선언 필드',
      withTeam({ ...team, songs: [{ ...song, youtubeUrl: '주소' }] }),
    ],
    ['누락된 일차', {}],
    ['null 곡', withTeam({ ...team, songs: [null] })],
  ])('%s를 400으로 거부한다', async (_name, body) => {
    await expect(validate(body)).rejects.toMatchObject({ status: 400 });
  });
  it.each(['expectedDeleteTeamIds', 'expectedDeleteSongIds'] as const)(
    '%s의 타입·형식·상한을 검증한다',
    async (field) => {
      for (const value of [
        undefined,
        null,
        '1',
        [1],
        ['x'],
        ['-1'],
        ['1.2'],
        Array.from({ length: TEAM_SETUP_MAX_EXPECTED_IDS + 1 }, () => '1'),
      ]) {
        await expect(
          validate({ ...apply, [field]: value }, ApplyTeamSetupDto),
        ).rejects.toMatchObject({ status: 400 });
      }
      await expect(
        validate({ ...apply, [field]: ['20', '1', '20'] }, ApplyTeamSetupDto),
      ).resolves.toBeInstanceOf(ApplyTeamSetupDto);
    },
  );
});

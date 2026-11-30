import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  normalizeKey,
  planTeamSetup,
  type CurrentSong,
  type CurrentTeam,
} from './team-setup.plan.js';
import type {
  TeamSetupRequestDto,
  TeamSetupTeamDto,
} from './dto/team-setup.dto.js';

const song = (
  id: bigint,
  title: string,
  songOrder: number | null = 1,
): CurrentSong => ({ id, title, singer: '가수', songOrder });
const currentTeam = (
  id: bigint,
  teamName: string,
  songs: CurrentSong[] = [],
): CurrentTeam => ({ id, teamName, day: 'day1', performanceOrder: 1, songs });
const inputTeam = (
  teamName: string,
  titles: string[] = [],
): TeamSetupTeamDto => ({
  teamName,
  slotCount: 4,
  songs: titles.map((title) => ({ title, singer: '가수' })),
});
const input = (...teams: TeamSetupTeamDto[]): TeamSetupRequestDto => ({
  days: [{ teams }],
});

describe('팀 세팅 순수 계획', () => {
  it('비교용 키만 NFC·trim·공백 축약·소문자로 정규화한다', () => {
    expect(normalizeKey('  한글  BAND\t 이름 '.normalize('NFD'))).toBe(
      '한글 band 이름',
    );
    expect(normalizeKey(null)).toBe('');
  });
  it('일차와 무관하게 팀명을 대응하고 새 팀과 미배정 삭제 팀을 구분한다', () => {
    const current = [
      currentTeam(1n, '기존 팀'),
      { ...currentTeam(9n, '삭제 팀', [song(90n, '삭제 곡')]), day: null },
    ];
    const request = {
      days: [
        { teams: [inputTeam('새 팀')] },
        { teams: [inputTeam(' 기존   팀 '), inputTeam('다른 팀')] },
      ],
    };
    const before = structuredClone(current);
    const requestBefore = structuredClone(request);
    const result = planTeamSetup(request, current);
    expect(
      result.days.map((day) => [
        day.day,
        day.teams.map((team) => [
          team.action,
          team.teamName,
          team.performanceOrder,
        ]),
      ]),
    ).toEqual([
      ['day1', [['create', '새 팀', 1]]],
      [
        'day2',
        [
          ['update', '기존 팀', 1],
          ['create', '다른 팀', 2],
        ],
      ],
    ]);
    expect(result.days[1].teams[0].teamId).toBe('1');
    expect(result.deleteTeams).toEqual([
      { teamId: '9', teamName: '삭제 팀', day: null, songCount: 1 },
    ]);
    expect(result.deleteSongIds).toEqual(['90']);
    expect(result.hasChanges).toBe(true);
    expect(current).toEqual(before);
    expect(request).toEqual(requestBefore);
  });
  it('대소문자·연속 공백·NFD로 곡을 대응하되 DB 표기를 보존하고 첫 중복만 유지한다', () => {
    const kept = { ...song(10n, '한글  Song', 3), singer: '가수  BAND' };
    const current = [
      currentTeam(1n, '한글  BAND', [
        kept,
        { ...kept, id: 11n },
        song(20n, '빠질 곡'),
      ]),
    ];
    const request = input({
      teamName: '한글 band'.normalize('NFD'),
      slotCount: 4,
      songs: [
        {
          singer: '가수 band'.normalize('NFD'),
          title: '한글 song'.normalize('NFD'),
        },
        { singer: 'New  Artist', title: 'New  Song' },
      ],
    });
    const result = planTeamSetup(request, current);
    expect(result.days[0].teams[0].songs).toEqual([
      {
        action: 'keep',
        songId: '10',
        singer: '가수  BAND',
        title: '한글  Song',
        songOrder: 1,
      },
      {
        action: 'create',
        songId: null,
        singer: 'New  Artist',
        title: 'New  Song',
        songOrder: 2,
      },
    ]);
    expect(
      result.days[0].teams[0].deleteSongs.map((song) => song.songId),
    ).toEqual(['11', '20']);
    expect(result.deleteSongIds).toEqual(['11', '20']);
  });
  it('빈 곡 배열은 기존 곡의 유지·삭제·순서 변경을 모두 하지 않는다', () => {
    const current = [
      currentTeam(1n, '미작성 팀', [song(10n, '기존 곡', null)]),
    ];
    const result = planTeamSetup(input(inputTeam('미작성 팀')), current);
    expect(result.days[0].teams[0]).toMatchObject({
      songsUnwritten: true,
      songs: [],
      deleteSongs: [],
    });
    expect(result.deleteSongIds).toEqual([]);
    expect(result.hasChanges).toBe(false);
    expect(result.warnings).toMatchObject([
      { code: 'SONGS_UNWRITTEN', day: 'day1', teamName: '미작성 팀' },
    ]);
  });
  it('입력 오류를 다른 일차까지 모아 DB 중복 오류보다 먼저 400으로 던진다', () => {
    const request = {
      days: [
        { teams: [{ ...inputTeam('중복 팀', ['곡', '곡']), slotCount: 1 }] },
        { teams: [inputTeam(' 중복   팀 ')] },
      ],
    };
    const current = [currentTeam(1n, 'DB 팀'), currentTeam(2n, 'db 팀')];
    try {
      planTeamSetup(request, current);
      throw new Error('입력 차단이 필요합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse() as {
        message: string[];
      };
      expect(response.message).toHaveLength(3);
      expect(response.message.join(' ')).toContain('중복 팀');
      expect(response.message.join(' ')).toContain('곡');
    }
  });
  it('입력이 정상이면 정규화한 DB 팀 중복을 409로 보고한다', () => {
    expect(() =>
      planTeamSetup(input(inputTeam('새 팀')), [
        currentTeam(1n, '한글 BAND'),
        currentTeam(2n, '한글  band'.normalize('NFD')),
      ]),
    ).toThrow(ConflictException);
  });
  it('팀별 경고 네 종류와 마지막 전체 삭제 경고를 조건·일차·팀 순서대로 만든다', () => {
    const request = {
      days: [
        { teams: [{ ...inputTeam('작성 팀', ['남길 곡']), slotCount: 3 }] },
        { teams: [inputTeam('새 미작성 팀')] },
      ],
    };
    const current = [
      currentTeam(1n, '작성 팀', [song(2n, '남길 곡'), song(3n, '삭제 곡')]),
      currentTeam(8n, '삭제 팀'),
    ];
    const result = planTeamSetup(request, current);
    expect(
      result.warnings.map(({ code, day, teamName }) => ({
        code,
        day,
        teamName,
      })),
    ).toEqual([
      { code: 'UNUSUAL_SLOT_COUNT', day: 'day1', teamName: '작성 팀' },
      { code: 'SONG_COUNT_MISMATCH', day: 'day1', teamName: '작성 팀' },
      { code: 'DELETE_SONGS', day: 'day1', teamName: '작성 팀' },
      { code: 'SONGS_UNWRITTEN', day: 'day2', teamName: '새 미작성 팀' },
      { code: 'DELETE_TEAMS', day: null, teamName: null },
    ]);
    expect(result.warnings.every((warning) => warning.message.length > 0)).toBe(
      true,
    );
    expect(result.warnings.at(-1)?.message).toContain('1');
  });
  it('삭제 목록은 삭제 팀 곡까지 포함해 큰 BigInt도 숫자 오름차순 문자열로 정렬한다', () => {
    const result = planTeamSetup(input(inputTeam('남길 팀', ['남길 곡'])), [
      currentTeam(10000000000000001n, '큰 삭제 팀', [
        song(10000000000000001n, '곡'),
      ]),
      currentTeam(10n, '삭제 팀', [song(10n, '곡')]),
      currentTeam(2n, '다른 삭제 팀', [song(2n, '곡')]),
      currentTeam(1n, '남길 팀', [song(1n, '남길 곡'), song(3n, '빠질 곡')]),
    ]);
    expect(result.deleteTeamIds).toEqual(['2', '10', '10000000000000001']);
    expect(result.deleteSongIds).toEqual(['2', '3', '10', '10000000000000001']);
  });
  it('정확한 4·6곡 팀은 경고가 없고 새 팀 곡은 모두 생성한다', () => {
    for (const count of [4, 6]) {
      const result = planTeamSetup(
        input({
          ...inputTeam(
            '새 팀',
            Array.from({ length: count }, (_, i) => `곡${i}`),
          ),
          slotCount: count,
        }),
        [],
      );
      expect(result.warnings).toEqual([]);
      expect(
        result.days[0].teams[0].songs.map((song) => [
          song.action,
          song.songOrder,
        ]),
      ).toEqual(Array.from({ length: count }, (_, i) => ['create', i + 1]));
    }
  });
  it('반영 결과 상태로 다시 계획하면 생성·삭제가 없고 hasChanges가 false다', () => {
    const request = input(
      inputTeam('기존 팀', ['첫 곡', '새 곡']),
      inputTeam('새 팀', ['신곡']),
    );
    const first = planTeamSetup(request, [
      currentTeam(1n, '기존 팀', [song(5n, '첫 곡', 4), song(6n, '삭제 곡')]),
    ]);
    let nextId = 100n;
    const applied: CurrentTeam[] = first.days.flatMap((day) =>
      day.teams.map((team) => ({
        id: team.teamId ? BigInt(team.teamId) : nextId++,
        teamName: team.teamName,
        day: day.day,
        performanceOrder: team.performanceOrder,
        songs: team.songs.map((song) => ({
          id: song.songId ? BigInt(song.songId) : nextId++,
          singer: song.singer,
          title: song.title,
          songOrder: song.songOrder,
        })),
      })),
    );
    const second = planTeamSetup(request, applied);
    expect(second.hasChanges).toBe(false);
    expect(second.deleteTeamIds).toEqual([]);
    expect(second.deleteSongIds).toEqual([]);
    expect(
      second.days[0].teams.every(
        (team) =>
          team.action === 'update' &&
          team.songs.every((song) => song.action === 'keep'),
      ),
    ).toBe(true);
  });
  it('팀 일차·공연 순서·곡 순서만 다른 경우에도 변경으로 판정한다', () => {
    const request = input(inputTeam('팀', ['곡']));
    const base = currentTeam(1n, '팀', [song(2n, '곡')]);
    expect(planTeamSetup(request, [base]).hasChanges).toBe(false);
    expect(planTeamSetup(request, [{ ...base, day: 'day2' }]).hasChanges).toBe(
      true,
    );
    expect(
      planTeamSetup(request, [{ ...base, performanceOrder: 2 }]).hasChanges,
    ).toBe(true);
    expect(
      planTeamSetup(request, [{ ...base, songs: [song(2n, '곡', null)] }])
        .hasChanges,
    ).toBe(true);
  });
});

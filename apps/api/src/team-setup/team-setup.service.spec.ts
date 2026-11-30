import { describe, expect, it, vi } from 'vitest';
import { TeamSetupService } from './team-setup.service.js';
import { planTeamSetup, type CurrentTeam } from './team-setup.plan.js';
import type {
  ApplyTeamSetupDto,
  TeamSetupRequestDto,
} from './dto/team-setup.dto.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { RevalidationService } from '../revalidation/revalidation.service.js';
import { SONG_ID_CONFLICT_MESSAGE } from '../songs/songs.constants.js';
import {
  TEAM_SETUP_BUSY_MESSAGE,
  TEAM_SETUP_LOCK_KEY,
  TEAM_SETUP_STALE_MESSAGE,
  TEAM_SETUP_TEAM_ID_CONFLICT_MESSAGE,
  TEAM_SETUP_TX_MAX_WAIT_MS,
  TEAM_SETUP_TX_TIMEOUT_MS,
} from './team-setup.constants.js';

const currentTeam = (
  id: bigint,
  teamName: string,
  titles: Array<[bigint, string]> = [],
): CurrentTeam => ({
  id,
  teamName,
  day: 'day1',
  performanceOrder: 1,
  songs: titles.map(([id, title], i) => ({
    id,
    title,
    singer: '가수',
    songOrder: i + 1,
  })),
});
const initial = (): CurrentTeam[] => [
  currentTeam(1n, '기존 팀', [
    [10n, '유지 곡'],
    [11n, '빠질 곡'],
  ]),
  currentTeam(2n, '삭제 팀', [[20n, '삭제 곡']]),
  currentTeam(3n, '미작성 팀', [[30n, '건드리면 안 되는 곡']]),
  { ...currentTeam(4n, '미배정 삭제 팀', [[40n, '삭제 곡']]), day: null },
];
const request = (): TeamSetupRequestDto => ({
  days: [
    {
      teams: [
        {
          teamName: '기존 팀',
          slotCount: 4,
          songs: ['유지 곡', '새 곡1', '새 곡2'].map((title) => ({
            title,
            singer: '가수',
          })),
        },
        {
          teamName: '새 팀',
          slotCount: 4,
          songs: [{ title: '새 팀 곡', singer: '가수' }],
        },
      ],
    },
    { teams: [{ teamName: '미작성 팀', slotCount: 4, songs: [] }] },
  ],
});
function applyRequest(current = initial()): ApplyTeamSetupDto {
  const dto = request();
  const plan = planTeamSetup(dto, current);
  return {
    ...dto,
    expectedDeleteTeamIds: plan.deleteTeamIds,
    expectedDeleteSongIds: plan.deleteSongIds,
  };
}

function setup(current = initial(), locked = true) {
  const events: string[] = [];
  let activeWrites = 0;
  let maxWrites = 0;
  async function write<T>(name: string, result: T): Promise<T> {
    activeWrites++;
    maxWrites = Math.max(maxWrites, activeWrites);
    events.push(name);
    await Promise.resolve();
    activeWrites--;
    return result;
  }
  const lineUp = {
    findMany: vi.fn(async (_args: unknown) => {
      events.push('read');
      return structuredClone(current);
    }),
    deleteMany: vi.fn((_args: { where: { id: { in: bigint[] } } }) =>
      write('deleteTeams', { count: 2 }),
    ),
    update: vi.fn(
      (args: {
        where: { id: bigint };
        data: { day: string; performanceOrder: number };
      }) => write(`updateTeam:${args.where.id}`, { id: args.where.id }),
    ),
    create: vi.fn(
      (_args: {
        data: { teamName: string; day: string; performanceOrder: number };
      }) => write('createTeam', { id: 100n }),
    ),
  };
  const setlist = {
    deleteMany: vi.fn((_args: { where: { id: { in: bigint[] } } }) =>
      write('deleteSongs', { count: 3 }),
    ),
    update: vi.fn(
      (args: { where: { id: bigint }; data: { songOrder: number } }) =>
        write(`updateSong:${args.where.id}`, { id: args.where.id }),
    ),
    createMany: vi.fn(
      (args: {
        data: Array<{
          teamId: bigint;
          title: string;
          singer: string | null;
          songOrder: number;
        }>;
      }) =>
        write(`createSongs:${args.data[0].teamId}`, {
          count: args.data.length,
        }),
    ),
  };
  const $queryRaw = vi.fn(
    async (strings: TemplateStringsArray, ..._values: unknown[]) => {
      if (strings.join('?').includes('pg_try_advisory_xact_lock')) {
        events.push('advisory');
        return [{ locked }];
      }
      events.push('lockTeams');
      return [];
    },
  );
  const tx = { lineUp, setlist, $queryRaw };
  const $transaction = vi.fn(
    async (fn: (client: typeof tx) => Promise<unknown>, _options: unknown) => {
      events.push('begin');
      try {
        const result = await fn(tx);
        events.push('commit');
        return result;
      } catch (error) {
        events.push('rollback');
        throw error;
      }
    },
  );
  const revalidate = vi.fn(async (_tags: string[]) => {
    events.push('revalidate');
    return true;
  });
  const prisma = { ...tx, $transaction } as unknown as PrismaService;
  const service = new TeamSetupService(prisma, {
    revalidate,
  } as unknown as RevalidationService);
  return {
    service,
    lineUp,
    setlist,
    $queryRaw,
    $transaction,
    revalidate,
    events,
    tx,
    maxWrites: () => maxWrites,
  };
}

function expectNoWrites(h: ReturnType<typeof setup>) {
  for (const fn of [
    h.lineUp.create,
    h.lineUp.update,
    h.lineUp.deleteMany,
    h.setlist.createMany,
    h.setlist.update,
    h.setlist.deleteMany,
  ])
    expect(fn).not.toHaveBeenCalled();
  expect(h.revalidate).not.toHaveBeenCalled();
}

describe('팀 세팅 서비스 — DB 대역', () => {
  it('미리보기는 곡 포함 조회 한 번만 하고 트랜잭션·잠금·쓰기·재검증을 하지 않는다', async () => {
    const h = setup();
    expect(await h.service.preview(request())).toEqual(
      planTeamSetup(request(), initial()),
    );
    expect(h.lineUp.findMany).toHaveBeenCalledExactlyOnceWith({
      include: {
        songs: {
          orderBy: [
            { songOrder: { sort: 'asc', nulls: 'last' } },
            { id: 'asc' },
          ],
        },
      },
      orderBy: { id: 'asc' },
    });
    expect(h.$transaction).not.toHaveBeenCalled();
    expect(h.$queryRaw).not.toHaveBeenCalled();
    expectNoWrites(h);
  });
  it('잠금·읽기·삭제·팀별 갱신과 생성을 순차 수행한 뒤 커밋하고 재검증한다', async () => {
    const h = setup();
    const result = await h.service.apply(applyRequest());
    expect(h.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      timeout: TEAM_SETUP_TX_TIMEOUT_MS,
      maxWait: TEAM_SETUP_TX_MAX_WAIT_MS,
    });
    expect(h.$queryRaw.mock.calls[0][0].join('?')).toBe(
      'SELECT pg_try_advisory_xact_lock(?) AS locked',
    );
    expect(h.$queryRaw.mock.calls[0][1]).toBe(TEAM_SETUP_LOCK_KEY);
    expect(h.$queryRaw.mock.calls[1][0].join('')).toBe(
      'SELECT id FROM "Line Up" FOR UPDATE',
    );
    expect(h.events).toEqual([
      'begin',
      'advisory',
      'lockTeams',
      'read',
      'deleteSongs',
      'deleteTeams',
      'updateTeam:1',
      'updateSong:10',
      'createSongs:1',
      'createTeam',
      'createSongs:100',
      'updateTeam:3',
      'commit',
      'revalidate',
    ]);
    expect(h.maxWrites()).toBe(1);
    expect(h.lineUp.findMany).toHaveBeenCalledTimes(1);
    expect(h.setlist.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: [11n, 20n, 40n] } },
    });
    expect(h.lineUp.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: { in: [2n, 4n] } },
    });
    expect(h.lineUp.update.mock.calls.map(([args]) => args)).toEqual([
      { where: { id: 1n }, data: { day: 'day1', performanceOrder: 1 } },
      { where: { id: 3n }, data: { day: 'day2', performanceOrder: 1 } },
    ]);
    expect(h.lineUp.create).toHaveBeenCalledExactlyOnceWith({
      data: { teamName: '새 팀', day: 'day1', performanceOrder: 2 },
    });
    expect(h.setlist.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 10n },
      data: { songOrder: 1 },
    });
    expect(h.setlist.createMany.mock.calls.map(([args]) => args.data)).toEqual([
      [
        { teamId: 1n, title: '새 곡1', singer: '가수', songOrder: 2 },
        { teamId: 1n, title: '새 곡2', singer: '가수', songOrder: 3 },
      ],
      [{ teamId: 100n, title: '새 팀 곡', singer: '가수', songOrder: 1 }],
    ]);
    expect(h.revalidate).toHaveBeenCalledExactlyOnceWith(['lineup']);
    expect(result).toEqual({
      summary: {
        createdTeams: 1,
        updatedTeams: 2,
        deletedTeams: 2,
        createdSongs: 3,
        keptSongs: 1,
        deletedSongs: 3,
      },
      revalidated: true,
    });
  });
  it('advisory 잠금이 사용 중이면 409이고 읽기·쓰기를 시작하지 않는다', async () => {
    const h = setup(initial(), false);
    await expect(h.service.apply(applyRequest())).rejects.toMatchObject({
      status: 409,
      message: TEAM_SETUP_BUSY_MESSAGE,
    });
    expect(h.events).toEqual(['begin', 'advisory', 'rollback']);
    expect(h.lineUp.findMany).not.toHaveBeenCalled();
    expectNoWrites(h);
  });
  it.each(['expectedDeleteTeamIds', 'expectedDeleteSongIds'] as const)(
    '%s가 다르면 쓰기 전에 409로 거부한다',
    async (field) => {
      for (const ids of [[], ['999']]) {
        const h = setup();
        await expect(
          h.service.apply({ ...applyRequest(), [field]: ids }),
        ).rejects.toMatchObject({
          status: 409,
          message: TEAM_SETUP_STALE_MESSAGE,
        });
        expect(h.events).toEqual([
          'begin',
          'advisory',
          'lockTeams',
          'read',
          'rollback',
        ]);
        expectNoWrites(h);
      }
    },
  );
  it('기대 삭제 목록의 순서와 중복은 무시한다', async () => {
    const h = setup();
    await expect(
      h.service.apply({
        ...applyRequest(),
        expectedDeleteTeamIds: ['4', '2', '4'],
        expectedDeleteSongIds: ['40', '20', '11', '11'],
      }),
    ).resolves.toMatchObject({ revalidated: true });
  });
  it('계획 계산의 400·409를 그대로 전파하고 쓰기·재검증을 하지 않는다', async () => {
    const duplicateInput = setup();
    const dto = applyRequest();
    dto.days[0].teams.push(dto.days[0].teams[0]);
    await expect(duplicateInput.service.apply(dto)).rejects.toMatchObject({
      status: 400,
    });
    expectNoWrites(duplicateInput);
    const duplicateCurrent = setup([
      currentTeam(1n, '중복 팀'),
      currentTeam(2n, '중복 팀'),
    ]);
    await expect(
      duplicateCurrent.service.apply(applyRequest()),
    ).rejects.toMatchObject({ status: 409 });
    expectNoWrites(duplicateCurrent);
  });
  it('삭제 목록이 비고 곡 미작성인 팀은 삭제·곡 쓰기 없이 갱신만 한다', async () => {
    const h = setup([currentTeam(1n, '미작성 팀', [[10n, '보존 곡']])]);
    const dto = {
      days: [{ teams: [{ teamName: '미작성 팀', slotCount: 4, songs: [] }] }],
      expectedDeleteTeamIds: [],
      expectedDeleteSongIds: [],
    };
    const result = await h.service.apply(dto);
    expect(result.summary).toEqual({
      createdTeams: 0,
      updatedTeams: 1,
      deletedTeams: 0,
      createdSongs: 0,
      keptSongs: 0,
      deletedSongs: 0,
    });
    expect(h.lineUp.deleteMany).not.toHaveBeenCalled();
    expect(h.setlist.deleteMany).not.toHaveBeenCalled();
    expect(h.setlist.update).not.toHaveBeenCalled();
    expect(h.setlist.createMany).not.toHaveBeenCalled();
  });
  it('재검증 실패 결과 false도 성공 응답으로 전달한다', async () => {
    const h = setup();
    h.revalidate.mockResolvedValueOnce(false);
    await expect(h.service.apply(applyRequest())).resolves.toMatchObject({
      revalidated: false,
    });
    expect(h.revalidate).toHaveBeenCalledTimes(1);
  });
  it.each(['team', 'song'] as const)(
    '%s id 충돌은 기존 메시지의 409이고 재검증하지 않는다',
    async (target) => {
      const h = setup();
      const error = Object.assign(new Error('id 충돌'), { code: 'P2002' });
      if (target === 'team') h.lineUp.create.mockRejectedValueOnce(error);
      else h.setlist.createMany.mockRejectedValueOnce(error);
      await expect(h.service.apply(applyRequest())).rejects.toMatchObject({
        status: 409,
        message:
          target === 'team'
            ? TEAM_SETUP_TEAM_ID_CONFLICT_MESSAGE
            : SONG_ID_CONFLICT_MESSAGE,
      });
      expect(h.events).not.toContain('commit');
      expect(h.revalidate).not.toHaveBeenCalled();
    },
  );
  it('커밋 자체가 실패해도 재검증을 호출하지 않는다', async () => {
    const h = setup();
    const error = new Error('커밋 실패');
    h.$transaction.mockImplementationOnce(async (fn) => {
      await fn(h.tx);
      throw error;
    });
    await expect(h.service.apply(applyRequest())).rejects.toBe(error);
    expect(h.revalidate).not.toHaveBeenCalled();
  });
});

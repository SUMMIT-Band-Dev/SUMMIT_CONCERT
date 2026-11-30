import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RevalidationService } from '../revalidation/revalidation.service.js';
import { mapUniqueViolation } from '../common/prisma-error.js';
import { SONG_ID_CONFLICT_MESSAGE } from '../songs/songs.constants.js';
import type {
  ApplyTeamSetupDto,
  TeamSetupRequestDto,
} from './dto/team-setup.dto.js';
import type {
  TeamSetupApplyResponse,
  TeamSetupPreviewResponse,
} from './dto/team-setup-response.js';
import { planTeamSetup, type CurrentTeam } from './team-setup.plan.js';
import {
  TEAM_SETUP_BUSY_MESSAGE,
  TEAM_SETUP_LOCK_KEY,
  TEAM_SETUP_STALE_MESSAGE,
  TEAM_SETUP_TEAM_ID_CONFLICT_MESSAGE,
  TEAM_SETUP_TX_MAX_WAIT_MS,
  TEAM_SETUP_TX_TIMEOUT_MS,
} from './team-setup.constants.js';

type TeamSetupClient = Pick<PrismaService, 'lineUp'>;

/** 팀별 추가 쿼리 없이 곡을 포함한 현재 상태를 한 번에 읽는다. */
async function loadCurrent(client: TeamSetupClient): Promise<CurrentTeam[]> {
  const teams = await client.lineUp.findMany({
    include: {
      songs: {
        orderBy: [{ songOrder: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
      },
    },
    orderBy: { id: 'asc' },
  });
  return teams.map((team) => ({
    id: team.id,
    teamName: team.teamName,
    day: team.day,
    performanceOrder: team.performanceOrder,
    songs: team.songs.map((song) => ({
      id: song.id,
      singer: song.singer,
      title: song.title,
      songOrder: song.songOrder,
    })),
  }));
}

function sameIds(expected: string[], actual: string[]): boolean {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return (
    expectedSet.size === actualSet.size &&
    [...expectedSet].every((id) => actualSet.has(id))
  );
}

@Injectable()
export class TeamSetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidation: RevalidationService,
  ) {}

  async preview(dto: TeamSetupRequestDto): Promise<TeamSetupPreviewResponse> {
    return planTeamSetup(dto, await loadCurrent(this.prisma));
  }

  async apply(dto: ApplyTeamSetupDto): Promise<TeamSetupApplyResponse> {
    const summary = await this.prisma.$transaction(
      async (tx) => {
        const [lock] = await tx.$queryRaw<
          Array<{ locked: boolean }>
        >`SELECT pg_try_advisory_xact_lock(${TEAM_SETUP_LOCK_KEY}) AS locked`;
        if (!lock.locked) throw new ConflictException(TEAM_SETUP_BUSY_MESSAGE);

        // common/lock-order.ts: Line Up 전체를 먼저 잠근 뒤 Setlist에 쓴다.
        // 동시 POST /teams의 새 행 생성은 이 잠금으로 막히지 않는다. 관리자 1인 전제로 수용한다.
        await tx.$queryRaw`SELECT id FROM "Line Up" FOR UPDATE`;
        const plan = planTeamSetup(dto, await loadCurrent(tx));
        if (
          !sameIds(dto.expectedDeleteTeamIds, plan.deleteTeamIds) ||
          !sameIds(dto.expectedDeleteSongIds, plan.deleteSongIds)
        ) {
          throw new ConflictException(TEAM_SETUP_STALE_MESSAGE);
        }

        const summary: TeamSetupApplyResponse['summary'] = {
          createdTeams: 0,
          updatedTeams: 0,
          deletedTeams: plan.deleteTeamIds.length,
          createdSongs: 0,
          keptSongs: 0,
          deletedSongs: plan.deleteSongIds.length,
        };
        if (plan.deleteSongIds.length) {
          await tx.setlist.deleteMany({
            where: { id: { in: plan.deleteSongIds.map((id) => BigInt(id)) } },
          });
        }
        if (plan.deleteTeamIds.length) {
          await tx.lineUp.deleteMany({
            where: { id: { in: plan.deleteTeamIds.map((id) => BigInt(id)) } },
          });
        }
        for (const day of plan.days) {
          for (const team of day.teams) {
            let teamId: bigint;
            if (team.action === 'update') {
              teamId = BigInt(team.teamId!);
              await tx.lineUp.update({
                where: { id: teamId },
                data: { day: day.day, performanceOrder: team.performanceOrder },
              });
              summary.updatedTeams++;
            } else {
              const created = await mapUniqueViolation(
                tx.lineUp.create({
                  data: {
                    teamName: team.teamName,
                    day: day.day,
                    performanceOrder: team.performanceOrder,
                  },
                }),
                TEAM_SETUP_TEAM_ID_CONFLICT_MESSAGE,
              );
              teamId = created.id;
              summary.createdTeams++;
            }
            if (team.songsUnwritten) continue;
            for (const song of team.songs) {
              if (song.action === 'keep') {
                await tx.setlist.update({
                  where: { id: BigInt(song.songId!) },
                  data: { songOrder: song.songOrder },
                });
                summary.keptSongs++;
              }
            }
            const newSongs = team.songs.filter(
              (song) => song.action === 'create',
            );
            if (newSongs.length) {
              await mapUniqueViolation(
                tx.setlist.createMany({
                  data: newSongs.map((song) => ({
                    teamId,
                    title: song.title,
                    singer: song.singer,
                    songOrder: song.songOrder,
                  })),
                }),
                SONG_ID_CONFLICT_MESSAGE,
              );
              summary.createdSongs += newSongs.length;
            }
          }
        }
        return summary;
      },
      { timeout: TEAM_SETUP_TX_TIMEOUT_MS, maxWait: TEAM_SETUP_TX_MAX_WAIT_MS },
    );

    const revalidated = await this.revalidation.revalidate(['lineup']);
    return { summary, revalidated };
  }
}

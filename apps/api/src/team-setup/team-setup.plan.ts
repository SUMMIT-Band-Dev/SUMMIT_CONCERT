import { BadRequestException, ConflictException } from '@nestjs/common';
import type { TeamSetupRequestDto } from './dto/team-setup.dto.js';
import type { TeamSetupPreviewResponse } from './dto/team-setup-response.js';
import { EXPECTED_SLOT_COUNTS } from './team-setup.constants.js';

export interface CurrentSong {
  id: bigint;
  title: string;
  singer: string | null;
  songOrder: number | null;
}

export interface CurrentTeam {
  id: bigint;
  teamName: string;
  day: string | null;
  performanceOrder: number | null;
  /** 서비스가 songOrder(NULL은 뒤) → id 순으로 읽어 넘긴다. */
  songs: CurrentSong[];
}

export type TeamSetupPlan = TeamSetupPreviewResponse;

/** 비교에만 사용하며 저장할 표기에는 적용하지 않는다. */
export function normalizeKey(value: string | null): string {
  return (value ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function songKey(song: { singer: string | null; title: string }): string {
  return `${normalizeKey(song.singer)}\u0000${normalizeKey(song.title)}`;
}

function sortedIds(ids: string[]): string[] {
  return ids.sort((a, b) =>
    BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0,
  );
}

/** DB 접근 없이 현재 상태와 입력으로 반영 계획을 만든다. */
export function planTeamSetup(
  input: TeamSetupRequestDto,
  current: CurrentTeam[],
): TeamSetupPlan {
  const errors: string[] = [];
  const requestedKeys = new Set<string>();
  for (const day of input.days) {
    for (const team of day.teams) {
      const key = normalizeKey(team.teamName);
      if (requestedKeys.has(key))
        errors.push(`팀명이 중복되었습니다: ${team.teamName}`);
      requestedKeys.add(key);
      const songs = new Set<string>();
      for (const song of team.songs) {
        const key = songKey(song);
        if (songs.has(key))
          errors.push(
            `팀 '${team.teamName}' 안에 중복 곡이 있습니다: ${song.singer} - ${song.title}`,
          );
        songs.add(key);
      }
      if (team.songs.length > team.slotCount)
        errors.push(`팀 '${team.teamName}'의 곡 수가 곡 칸 수를 초과합니다.`);
    }
  }
  if (errors.length) throw new BadRequestException(errors);

  const currentByKey = new Map<string, CurrentTeam>();
  const conflicts: string[] = [];
  for (const team of current) {
    const key = normalizeKey(team.teamName);
    if (currentByKey.has(key))
      conflicts.push(`DB에 중복 팀명이 있습니다: ${team.teamName}`);
    currentByKey.set(key, team);
  }
  if (conflicts.length) throw new ConflictException(conflicts);

  const removedTeams = current.filter(
    (team) => !requestedKeys.has(normalizeKey(team.teamName)),
  );
  const plan: TeamSetupPlan = {
    days: [],
    deleteTeams: removedTeams.map((team) => ({
      teamId: team.id.toString(),
      teamName: team.teamName,
      day: team.day,
      songCount: team.songs.length,
    })),
    deleteTeamIds: sortedIds(removedTeams.map((team) => team.id.toString())),
    deleteSongIds: removedTeams.flatMap((team) =>
      team.songs.map((song) => song.id.toString()),
    ),
    warnings: [],
    hasChanges: removedTeams.length > 0,
  };

  plan.days = input.days.map((inputDay, dayIndex) => {
    const day = `day${dayIndex + 1}`;
    return {
      day,
      teams: inputDay.teams.map((inputTeam, teamIndex) => {
        const existing = currentByKey.get(normalizeKey(inputTeam.teamName));
        const performanceOrder = teamIndex + 1;
        const team: TeamSetupPlan['days'][number]['teams'][number] = {
          action: existing ? 'update' : 'create',
          teamId: existing?.id.toString() ?? null,
          teamName: existing?.teamName ?? inputTeam.teamName,
          performanceOrder,
          slotCount: inputTeam.slotCount,
          songsUnwritten: inputTeam.songs.length === 0,
          songs: [],
          deleteSongs: [],
        };
        if (
          !existing ||
          existing.day !== day ||
          existing.performanceOrder !== performanceOrder
        )
          plan.hasChanges = true;

        // 현재 조회 순서의 첫 곡만 대응시키고 나머지 중복 행은 삭제 대상으로 남긴다.
        const songsByKey = new Map<string, CurrentSong>();
        for (const song of existing?.songs ?? []) {
          const key = songKey(song);
          if (!songsByKey.has(key)) songsByKey.set(key, song);
        }
        const keptIds = new Set<bigint>();
        team.songs = inputTeam.songs.map((song, songIndex) => {
          const kept = songsByKey.get(songKey(song));
          const songOrder = songIndex + 1;
          if (kept) keptIds.add(kept.id);
          if (!kept || kept.songOrder !== songOrder) plan.hasChanges = true;
          return {
            action: kept ? 'keep' : 'create',
            songId: kept?.id.toString() ?? null,
            singer: kept ? kept.singer : song.singer,
            title: kept ? kept.title : song.title,
            songOrder,
          };
        });
        if (!team.songsUnwritten) {
          team.deleteSongs = (existing?.songs ?? [])
            .filter((song) => !keptIds.has(song.id))
            .map((song) => ({
              songId: song.id.toString(),
              singer: song.singer,
              title: song.title,
            }));
          plan.deleteSongIds.push(
            ...team.deleteSongs.map((song) => song.songId),
          );
          if (team.deleteSongs.length) plan.hasChanges = true;
        }

        const warn = (
          code: TeamSetupPlan['warnings'][number]['code'],
          message: string,
        ) => {
          plan.warnings.push({ code, day, teamName: team.teamName, message });
        };
        if (!EXPECTED_SLOT_COUNTS.some((count) => count === team.slotCount))
          warn(
            'UNUSUAL_SLOT_COUNT',
            `'${team.teamName}'의 곡 칸 수가 4 또는 6이 아닙니다.`,
          );
        if (
          inputTeam.songs.length > 0 &&
          inputTeam.songs.length < team.slotCount
        )
          warn(
            'SONG_COUNT_MISMATCH',
            `'${team.teamName}'의 작성된 곡 수와 곡 칸 수가 다릅니다.`,
          );
        if (team.songsUnwritten)
          warn(
            'SONGS_UNWRITTEN',
            `'${team.teamName}'의 곡이 미작성 상태입니다. ${existing ? '기존 곡은 유지합니다.' : '곡 없이 팀을 생성합니다.'}`,
          );
        if (team.deleteSongs.length)
          warn(
            'DELETE_SONGS',
            `'${team.teamName}'의 곡 ${team.deleteSongs.length}개를 삭제합니다.`,
          );
        return team;
      }),
    };
  });
  if (removedTeams.length)
    plan.warnings.push({
      code: 'DELETE_TEAMS',
      day: null,
      teamName: null,
      message: `팀 ${removedTeams.length}개와 소속 곡을 삭제합니다.`,
    });
  plan.deleteSongIds = sortedIds(plan.deleteSongIds);
  return plan;
}

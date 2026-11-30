import type { TeamSetupRequest } from "@/lib/api/team-setup";
import { moveId } from "@/lib/reorder";
import { isExpectedSongCount } from "@/lib/songs/song-count";
import { SINGER_MAX_LENGTH, SONG_TITLE_MAX_LENGTH } from "@/lib/songs/song-schema";
import { TEAM_NAME_MAX_LENGTH } from "@/lib/teams/team-schema";
import type { ParsedDay } from "./cue-sheet";
import { TEAM_SETUP_LIMITS } from "./limits";

export interface DraftSong {
  key: string;
  singer: string;
  title: string;
  cell: string | null;
  raw: string | null;
}
export interface DraftTeam {
  key: string;
  label: string | null;
  teamName: string;
  slotCount: number;
  cell: string | null;
  songs: DraftSong[];
}
export interface DraftDay {
  key: string;
  sheetName: string;
  teams: DraftTeam[];
}
export type Draft = DraftDay[];
/** 문제가 가리키는 입력란. 화면이 문구가 아니라 이 값으로 해당 입력란을 강조한다. */
export type DraftIssueField = "day" | "teamName" | "slotCount" | "singer" | "title" | "song";
export interface DraftIssue {
  dayKey: string;
  teamKey: string | null;
  songKey: string | null;
  cell: string | null;
  field: DraftIssueField;
  message: string;
}

const compact = (value: string) => value.trim().replace(/\s+/g, " ");
export function normalizeKey(value: string): string {
  return compact(value.normalize("NFC")).toLowerCase();
}

export function createDraft(days: ParsedDay[]): Draft {
  return days.map((day, d) => ({
    ...day,
    key: `day-${d}`,
    teams: day.teams.map((team, t) => ({
      ...team,
      key: `team-${d}-${t}`,
      songs: team.songs.map((song, s) => ({ ...song, key: `song-${d}-${t}-${s}` })),
    })),
  }));
}

function editTeam(draft: Draft, teamKey: string, edit: (team: DraftTeam) => DraftTeam): Draft {
  if (!draft.some((day) => day.teams.some((team) => team.key === teamKey))) return draft;
  return draft.map((day) =>
    day.teams.some((team) => team.key === teamKey)
      ? { ...day, teams: day.teams.map((team) => (team.key === teamKey ? edit(team) : team)) }
      : day,
  );
}
function findSongTeam(draft: Draft, songKey: string): DraftTeam | undefined {
  return draft.flatMap((day) => day.teams).find((team) => team.songs.some((song) => song.key === songKey));
}
export function updateTeamName(draft: Draft, teamKey: string, value: string): Draft {
  return editTeam(draft, teamKey, (team) => ({ ...team, teamName: value }));
}
export function updateSong(draft: Draft, songKey: string, field: "singer" | "title", value: string): Draft {
  const team = findSongTeam(draft, songKey);
  return team
    ? editTeam(draft, team.key, (team) => ({
        ...team,
        songs: team.songs.map((song) => (song.key === songKey ? { ...song, [field]: value } : song)),
      }))
    : draft;
}
export function swapSingerTitle(draft: Draft, teamKey: string, songKey?: string): Draft {
  const team = draft.flatMap((day) => day.teams).find((team) => team.key === teamKey);
  if (!team || (songKey !== undefined && !team.songs.some((song) => song.key === songKey))) return draft;
  return editTeam(draft, teamKey, (team) => ({
    ...team,
    songs: team.songs.map((song) =>
      songKey === undefined || song.key === songKey ? { ...song, singer: song.title, title: song.singer } : song,
    ),
  }));
}
/** 모든 팀의 모든 곡에서 가수와 제목을 맞바꾼다. 곡이 하나도 없으면 입력을 그대로 돌려준다. */
export function swapAllSingerTitle(draft: Draft): Draft {
  if (!draft.some((day) => day.teams.some((team) => team.songs.length > 0))) return draft;
  return draft.map((day) => ({
    ...day,
    teams: day.teams.map((team) => ({
      ...team,
      songs: team.songs.map((song) => ({ ...song, singer: song.title, title: song.singer })),
    })),
  }));
}
export function addSong(draft: Draft, teamKey: string, songKey: string): Draft {
  return editTeam(draft, teamKey, (team) => ({
    ...team,
    slotCount: Math.max(team.slotCount, team.songs.length + 1),
    songs: [...team.songs, { key: songKey, singer: "", title: "", cell: null, raw: null }],
  }));
}
export function removeSong(draft: Draft, songKey: string): Draft {
  const team = findSongTeam(draft, songKey);
  return team ? editTeam(draft, team.key, (team) => ({ ...team, songs: team.songs.filter((song) => song.key !== songKey) })) : draft;
}
export function moveSong(draft: Draft, teamKey: string, activeKey: string, overKey: string): Draft {
  const team = draft.flatMap((day) => day.teams).find((team) => team.key === teamKey);
  if (!team) return draft;
  const ids = moveId(
    team.songs.map((song) => song.key),
    activeKey,
    overKey,
  );
  return ids
    ? editTeam(draft, teamKey, (team) => ({ ...team, songs: ids.map((id) => team.songs.find((song) => song.key === id)!) }))
    : draft;
}
export function setSlotCount(draft: Draft, teamKey: string, value: number): Draft {
  return editTeam(draft, teamKey, (team) => ({ ...team, slotCount: value }));
}
export function addTeam(draft: Draft, dayKey: string, teamKey: string): Draft {
  if (!draft.some((day) => day.key === dayKey)) return draft;
  return draft.map((day) =>
    day.key !== dayKey
      ? day
      : { ...day, teams: [...day.teams, { key: teamKey, label: null, teamName: "", slotCount: 4, cell: null, songs: [] }] },
  );
}
export function removeTeam(draft: Draft, teamKey: string): Draft {
  if (!draft.some((day) => day.teams.some((team) => team.key === teamKey))) return draft;
  return draft.map((day) =>
    day.teams.some((team) => team.key === teamKey) ? { ...day, teams: day.teams.filter((team) => team.key !== teamKey) } : day,
  );
}
export function moveTeam(draft: Draft, dayKey: string, activeKey: string, overKey: string): Draft {
  const day = draft.find((day) => day.key === dayKey);
  if (!day) return draft;
  const ids = moveId(
    day.teams.map((team) => team.key),
    activeKey,
    overKey,
  );
  return ids
    ? draft.map((day) => (day.key !== dayKey ? day : { ...day, teams: ids.map((id) => day.teams.find((team) => team.key === id)!) }))
    : draft;
}
export function moveTeamToDay(draft: Draft, teamKey: string, targetDayKey: string): Draft {
  const source = draft.find((day) => day.teams.some((team) => team.key === teamKey));
  const target = draft.find((day) => day.key === targetDayKey);
  if (!source || !target || source === target) return draft;
  const team = source.teams.find((team) => team.key === teamKey)!;
  return draft.map((day) =>
    day === source
      ? { ...day, teams: day.teams.filter((team) => team.key !== teamKey) }
      : day === target
        ? { ...day, teams: [...day.teams, team] }
        : day,
  );
}

export function toTeamSetupRequest(draft: Draft): TeamSetupRequest {
  return {
    days: draft.map((day) => ({
      teams: day.teams.map((team) => ({
        teamName: compact(team.teamName),
        slotCount: team.slotCount,
        songs: team.songs.map((song) => ({ singer: compact(song.singer), title: compact(song.title) })),
      })),
    })),
  };
}
export function slotBadge(team: DraftTeam): { text: string; warning: boolean } {
  if (!Number.isFinite(team.slotCount)) return { text: `${team.songs.length}/?곡`, warning: true };
  return {
    text: `${team.songs.length}/${team.slotCount}곡`,
    warning: !isExpectedSongCount(team.slotCount) || team.songs.length !== team.slotCount,
  };
}

export function validateDraft(draft: Draft): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const teamNames = new Set<string>();
  for (const day of draft) {
    const dayIssue = (message: string) =>
      issues.push({ dayKey: day.key, teamKey: null, songKey: null, cell: null, field: "day", message });
    if (day.teams.length === 0) dayIssue("팀이 없는 일차입니다. 팀을 추가하거나 다른 일차의 팀을 옮겨 주세요.");
    if (day.teams.length > TEAM_SETUP_LIMITS.maxTeamsPerDay)
      dayIssue(`일차별 팀은 ${TEAM_SETUP_LIMITS.maxTeamsPerDay}개까지 입력할 수 있습니다.`);
    for (const team of day.teams) {
      const teamIssue = (field: DraftIssueField, message: string) =>
        issues.push({ dayKey: day.key, teamKey: team.key, songKey: null, cell: team.cell, field, message });
      const teamName = compact(team.teamName);
      const teamKey = normalizeKey(teamName);
      if (!teamName) teamIssue("teamName", "팀 이름을 입력해 주세요.");
      if (teamName.length > TEAM_NAME_MAX_LENGTH) teamIssue("teamName", `팀 이름은 ${TEAM_NAME_MAX_LENGTH}자를 넘을 수 없습니다.`);
      if (teamNames.has(teamKey)) teamIssue("teamName", `팀 이름이 중복되었습니다: ${teamName}`);
      teamNames.add(teamKey);
      if (!Number.isInteger(team.slotCount) || team.slotCount < 1 || team.slotCount > TEAM_SETUP_LIMITS.maxSlots)
        teamIssue("slotCount", `곡 개수는 1~${TEAM_SETUP_LIMITS.maxSlots} 사이로 입력해 주세요.`);
      if (team.songs.length > team.slotCount) teamIssue("slotCount", "곡 개수보다 작성된 곡이 많습니다. 곡 개수를 늘리거나 곡을 삭제해 주세요.");
      const songKeys = new Set<string>();
      for (const song of team.songs) {
        const songIssue = (field: DraftIssueField, message: string) =>
          issues.push({ dayKey: day.key, teamKey: team.key, songKey: song.key, cell: song.cell, field, message });
        const singer = compact(song.singer);
        const title = compact(song.title);
        if (!singer && !title && song.raw) songIssue("song", `엑셀 곡명 형식을 확인해 가수와 제목을 입력해 주세요. (원문: ${song.raw})`);
        else {
          if (!singer) songIssue("singer", "가수를 입력해 주세요.");
          if (!title) songIssue("title", "곡 제목을 입력해 주세요.");
        }
        if (singer.length > SINGER_MAX_LENGTH) songIssue("singer", `가수는 ${SINGER_MAX_LENGTH}자를 넘을 수 없습니다.`);
        if (title.length > SONG_TITLE_MAX_LENGTH) songIssue("title", `곡 제목은 ${SONG_TITLE_MAX_LENGTH}자를 넘을 수 없습니다.`);
        const key = `${normalizeKey(singer)}\u0000${normalizeKey(title)}`;
        if (songKeys.has(key)) songIssue("song", `같은 팀에 중복된 곡이 있습니다: ${singer} - ${title}`);
        songKeys.add(key);
      }
    }
  }
  return issues;
}

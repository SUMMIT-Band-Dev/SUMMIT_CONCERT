import type { TeamSetupRequest } from "@/lib/api/team-setup";
import { isExpectedSongCount } from "@/lib/songs/song-count";
import type { ParsedDay, ParsedTeam } from "./cue-sheet";

export function swapSingerTitle(days: ParsedDay[], dayIndex: number, teamIndex: number, songIndex?: number): ParsedDay[] {
  const team = days[dayIndex]?.teams[teamIndex];
  if (!team || (songIndex !== undefined && !team.songs[songIndex])) return days;
  return days.map((day, d) =>
    d !== dayIndex
      ? day
      : {
          ...day,
          teams: day.teams.map((team, t) =>
            t !== teamIndex
              ? team
              : {
                  ...team,
                  songs: team.songs.map((song, s) =>
                    songIndex !== undefined && s !== songIndex ? song : { ...song, singer: song.title, title: song.singer },
                  ),
                },
          ),
        },
  );
}

export function toTeamSetupRequest(days: ParsedDay[]): TeamSetupRequest {
  return {
    days: days.map((day) => ({
      teams: day.teams.map((team) => ({
        teamName: team.teamName,
        slotCount: team.slotCount,
        songs: team.songs.map(({ singer, title }) => ({ singer, title })),
      })),
    })),
  };
}

export function slotBadge(team: ParsedTeam): { text: string; warning: boolean } {
  return {
    text: `${team.songs.length}/${team.slotCount}곡`,
    warning: !isExpectedSongCount(team.slotCount) || team.songs.length !== team.slotCount,
  };
}

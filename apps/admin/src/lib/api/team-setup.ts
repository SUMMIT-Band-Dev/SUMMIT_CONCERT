// 미러링: apps/api/src/team-setup/dto/team-setup-response.ts · team-setup.dto.ts
import { apiRequest, type ApiRequestOptions } from "./client";

export interface TeamSetupRequest {
  days: Array<{ teams: Array<{ teamName: string; slotCount: number; songs: Array<{ singer: string; title: string }> }> }>;
}
export type ApplyTeamSetupRequest = TeamSetupRequest & { expectedDeleteTeamIds: string[]; expectedDeleteSongIds: string[] };
export const TEAM_SETUP_APPLY_TIMEOUT_MS = 60_000;

export function previewTeamSetup(
  body: TeamSetupRequest,
  options: Pick<ApiRequestOptions, "signal" | "timeoutMs"> = {},
): Promise<TeamSetupPreviewResponse> {
  return apiRequest<TeamSetupPreviewResponse>("/team-setup/preview", { method: "POST", body, ...options });
}
export function applyTeamSetup(
  body: ApplyTeamSetupRequest,
  options: Pick<ApiRequestOptions, "signal" | "timeoutMs"> = {},
): Promise<TeamSetupApplyResponse> {
  return apiRequest<TeamSetupApplyResponse>("/team-setup/apply", {
    method: "POST",
    body,
    timeoutMs: TEAM_SETUP_APPLY_TIMEOUT_MS,
    ...options,
  });
}

export type TeamSetupWarningCode = "UNUSUAL_SLOT_COUNT" | "SONG_COUNT_MISMATCH" | "SONGS_UNWRITTEN" | "DELETE_SONGS" | "DELETE_TEAMS";

export interface TeamSetupPreviewResponse {
  days: Array<{
    day: string;
    teams: Array<{
      action: "create" | "update";
      teamId: string | null;
      teamName: string;
      performanceOrder: number;
      slotCount: number;
      songsUnwritten: boolean;
      songs: Array<{
        action: "keep" | "create";
        songId: string | null;
        singer: string | null;
        title: string;
        songOrder: number;
      }>;
      deleteSongs: Array<{
        songId: string;
        singer: string | null;
        title: string;
      }>;
    }>;
  }>;
  deleteTeams: Array<{
    teamId: string;
    teamName: string;
    day: string | null;
    songCount: number;
  }>;
  deleteTeamIds: string[];
  deleteSongIds: string[];
  warnings: Array<{
    code: TeamSetupWarningCode;
    day: string | null;
    teamName: string | null;
    message: string;
  }>;
  hasChanges: boolean;
}

export interface TeamSetupApplyResponse {
  summary: {
    createdTeams: number;
    updatedTeams: number;
    deletedTeams: number;
    createdSongs: number;
    keptSongs: number;
    deletedSongs: number;
  };
  revalidated: boolean;
}

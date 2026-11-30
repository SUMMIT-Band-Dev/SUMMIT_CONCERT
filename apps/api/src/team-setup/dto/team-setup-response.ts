export type TeamSetupWarningCode =
  | 'UNUSUAL_SLOT_COUNT'
  | 'SONG_COUNT_MISMATCH'
  | 'SONGS_UNWRITTEN'
  | 'DELETE_SONGS'
  | 'DELETE_TEAMS';

export interface TeamSetupPreviewResponse {
  days: Array<{
    day: string;
    teams: Array<{
      action: 'create' | 'update';
      teamId: string | null;
      teamName: string;
      performanceOrder: number;
      slotCount: number;
      songsUnwritten: boolean;
      songs: Array<{
        action: 'keep' | 'create';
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

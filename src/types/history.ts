/** 과거 무대 보기 갤러리의 재생목록 한 칸 */
export type HistoryPlaylistSummary = {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  videoCount: number;
};

export type HistoryVideoContent = {
  youtubeVideoId: string;
  title: string;
  channelTitle: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
};

/** 재생목록 하나와 그 안의 영상(재생목록 순서대로) */
export type HistoryPlaylistDetail = {
  id: string;
  youtubePlaylistId: string;
  title: string;
  thumbnailUrl: string | null;
  videos: HistoryVideoContent[];
};

import { cache } from "react";
import { createContentClient } from "@/lib/supabase-content";
import {
  ConcertContentError,
  readId,
  readNumber,
  readOptionalString,
  readRow,
  readRows,
  readString,
} from "@/lib/concert-content";
import type { HistoryPlaylistDetail, HistoryPlaylistSummary, HistoryVideoContent } from "@/types/history";

// 어드민이 등록한 유튜브 재생목록(과거 무대 보기). 공개 사이트는 DB에 저장된 내용을 읽고 유튜브를 직접 호출하지 않는다.
// 태그 "history"는 어드민 저장 시 재검증된다(apps/api history.service.ts).

/** 썸네일은 서버가 https 주소만 저장하지만, 화면에 쓰기 전에 한 번 더 거른다 */
function readThumbnail(value: unknown, queryName: string): string | null {
  const url = readOptionalString(value, queryName);
  return url && url.startsWith("https://") ? url : null;
}

function readOptionalNumber(value: unknown, queryName: string): number | null {
  return value === null || value === undefined ? null : readNumber(value, queryName);
}

/** 갤러리용 재생목록 목록(어드민이 정한 순서) */
export const getHistoryPlaylists = cache(async (): Promise<HistoryPlaylistSummary[]> => {
  const queryName = "getHistoryPlaylists";
  const client = createContentClient(["history"]);
  const { data, error } = await client
    .from("HistoryPlaylist")
    .select("id, title, thumbnailUrl, videos:HistoryVideo(count)")
    .order("sortOrder", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw new ConcertContentError(queryName);

  return readRows(data, queryName).map((row) => {
    // 연결 테이블의 개수는 [{ count: n }] 모양으로 온다
    const counted = Array.isArray(row.videos) ? readRow(row.videos[0], queryName) : null;
    return {
      id: readId(row.id, queryName).toString(),
      title: readString(row.title, queryName),
      thumbnailUrl: readThumbnail(row.thumbnailUrl, queryName),
      videoCount: counted ? readNumber(counted.count, queryName) : 0,
    };
  });
});

/** 재생목록 하나와 영상. 숫자가 아닌 id이거나 없는 재생목록이면 null */
export const getHistoryPlaylist = cache(async (id: string): Promise<HistoryPlaylistDetail | null> => {
  if (!/^\d{1,15}$/.test(id)) return null;

  const queryName = "getHistoryPlaylist";
  const client = createContentClient(["history"]);
  const { data, error } = await client
    .from("HistoryPlaylist")
    .select(
      "id, youtubePlaylistId, title, thumbnailUrl, videos:HistoryVideo(youtubeVideoId, title, channelTitle, thumbnailUrl, durationSeconds, position)",
    )
    .eq("id", id)
    .order("position", { ascending: true, referencedTable: "HistoryVideo" })
    .maybeSingle();
  if (error) throw new ConcertContentError(queryName);
  if (data === null) return null;

  const row = readRow(data, queryName);
  const videos: HistoryVideoContent[] = readRows(row.videos, queryName).map((video) => ({
    youtubeVideoId: readString(video.youtubeVideoId, queryName),
    title: readString(video.title, queryName),
    channelTitle: readOptionalString(video.channelTitle, queryName),
    thumbnailUrl: readThumbnail(video.thumbnailUrl, queryName),
    durationSeconds: readOptionalNumber(video.durationSeconds, queryName),
  }));

  return {
    id: readId(row.id, queryName).toString(),
    youtubePlaylistId: readString(row.youtubePlaylistId, queryName),
    title: readString(row.title, queryName),
    thumbnailUrl: readThumbnail(row.thumbnailUrl, queryName),
    videos,
  };
});

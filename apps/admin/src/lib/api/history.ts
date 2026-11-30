// 미러링: apps/api/src/history/history.controller.ts
import { apiRequest, type ApiRequestOptions } from "./client";
import type { HistoryPlaylist, SaveResult } from "./types";

type RequestOptions = Pick<ApiRequestOptions, "signal">;

// 등록·링크 수정·다시 불러오기는 서버가 유튜브를 최대 9번 호출한다(호출당 최대 8초). 그 시간을 기다릴 수 있게 길게 잡는다.
export const PLAYLIST_SYNC_TIMEOUT_MS = 90_000;

export function listPlaylists(options: RequestOptions = {}): Promise<HistoryPlaylist[]> {
  return apiRequest("/history/playlists", options);
}

export function getPlaylist(id: string, options: RequestOptions = {}): Promise<HistoryPlaylist> {
  return apiRequest(`/history/playlists/${encodeURIComponent(id)}`, options);
}

export function createPlaylist(url: string, options: RequestOptions = {}): Promise<SaveResult<HistoryPlaylist>> {
  return apiRequest("/history/playlists", { method: "POST", body: { url }, timeoutMs: PLAYLIST_SYNC_TIMEOUT_MS, ...options });
}

/** 제목과 링크 중 보낸 것만 바꾼다. 링크가 다른 재생목록으로 바뀌면 영상이 통째로 바뀐다 */
export function updatePlaylist(
  id: string,
  input: { title?: string; url?: string },
  options: RequestOptions = {},
): Promise<SaveResult<HistoryPlaylist>> {
  return apiRequest(`/history/playlists/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: input,
    timeoutMs: PLAYLIST_SYNC_TIMEOUT_MS,
    ...options,
  });
}

export function refreshPlaylist(id: string, options: RequestOptions = {}): Promise<SaveResult<HistoryPlaylist>> {
  return apiRequest(`/history/playlists/${encodeURIComponent(id)}/refresh`, {
    method: "POST",
    timeoutMs: PLAYLIST_SYNC_TIMEOUT_MS,
    ...options,
  });
}

export function deletePlaylist(id: string, options: RequestOptions = {}): Promise<SaveResult<{ id: string }>> {
  return apiRequest(`/history/playlists/${encodeURIComponent(id)}`, { method: "DELETE", ...options });
}

/** 등록된 재생목록 id를 전부, 원하는 순서대로 보낸다 */
export function reorderPlaylists(ids: string[], options: RequestOptions = {}): Promise<SaveResult<HistoryPlaylist[]>> {
  return apiRequest("/history/playlists/order", { method: "PUT", body: { ids }, ...options });
}

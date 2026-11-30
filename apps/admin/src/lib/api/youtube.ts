// 유튜브 URL 관리 (F025). 미러링: apps/api/src/youtube/youtube-url.controller.ts
import { apiRequest, type ApiRequestOptions } from "./client";
import type { Song } from "./types";

/** PUT /songs/:id/youtube-url. 유효한 유튜브 주소를 정규화해 저장한다. */
export function updateYoutubeUrl(songId: string, url: string, options: Pick<ApiRequestOptions, "signal"> = {}): Promise<Song> {
  return apiRequest<Song>(`/songs/${encodeURIComponent(songId)}/youtube-url`, { method: "PUT", body: { url }, ...options });
}

/** DELETE /songs/:id/youtube-url. 빈 값 저장 시 연결을 해제한다. */
export function removeYoutubeUrl(songId: string, options: Pick<ApiRequestOptions, "signal"> = {}): Promise<Song> {
  return apiRequest<Song>(`/songs/${encodeURIComponent(songId)}/youtube-url`, { method: "DELETE", ...options });
}

// ── 자동 연결 ─────────────────────────────────────────────────────────
// 미러링: apps/api/src/youtube/youtube-auto-link.service.ts, youtube-auto-link.controller.ts

export type AutoLinkStatus = "linked" | "skipped" | "no_result" | "error";
export type AutoLinkStopReason = "quota" | "key";

/** 곡 하나의 처리 결과 */
export interface AutoLinkItem {
  songId: string;
  status: AutoLinkStatus;
  /** 연결한 영상 주소(`linked`일 때만) */
  url: string | null;
  videoTitle: string | null;
  channelTitle: string | null;
  /** 영상 제목에 곡 제목이 들어 있으면 true. false인 연결은 틀렸을 수 있어 사람이 확인해야 한다 */
  titleMatched: boolean;
  message: string | null;
}

export interface AutoLinkResponse {
  items: AutoLinkItem[];
  /** 검색을 계속할 수 없어 남은 곡을 처리하지 않고 멈춘 이유. 끝까지 처리했으면 null */
  stopped: AutoLinkStopReason | null;
}

/** 곡마다 외부 검색을 하므로 기본 15초보다 길게 잡는다(곡당 최악 5초 × 5곡 + 여유) */
export const AUTO_LINK_TIMEOUT_MS = 60_000;

/** POST /youtube/auto-link. 미연결 곡을 유튜브에서 검색해 영상에 연결한다. 이미 연결된 곡은 건드리지 않는다. */
export function autoLinkYoutube(songIds: string[], options: Pick<ApiRequestOptions, "signal"> = {}): Promise<AutoLinkResponse> {
  return apiRequest<AutoLinkResponse>("/youtube/auto-link", {
    method: "POST",
    body: { songIds },
    timeoutMs: AUTO_LINK_TIMEOUT_MS,
    ...options,
  });
}

// 곡(Setlist) · 앨범 커버 API.
// 미러링: apps/api/src/songs/{team-songs,songs}.controller.ts, apps/api/src/album-cover/album-cover.controller.ts
//
// 곡 삭제와 팀 내 곡 전체 재정렬을 지원한다.

import { apiRequest, type ApiRequestOptions } from "./client";
import type { AlbumCoverCandidate, Song } from "./types";

/**
 * GET /teams/:teamId/songs. 서버가 songOrder → id 순으로 정렬한다.
 *
 * 없는 팀은 빈 배열이 아니라 404다(잘못된 id와 "아직 곡 없음"을 구분할 수 있게).
 */
export function listTeamSongs(teamId: string, options: Pick<ApiRequestOptions, "signal"> = {}): Promise<Song[]> {
  return apiRequest<Song[]>(`/teams/${encodeURIComponent(teamId)}/songs`, options);
}

/** 곡 삭제 후 남은 곡을 1..N 순서로 돌려준다. */
export function deleteSong(id: string, options: Pick<ApiRequestOptions, "signal"> = {}): Promise<Song[]> {
  return apiRequest<Song[]>(`/songs/${encodeURIComponent(id)}`, { method: "DELETE", ...options });
}

/** 팀의 곡 id 전체를 원하는 순서대로 보낸다. */
export function reorderTeamSongs(
  teamId: string,
  songIds: string[],
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<Song[]> {
  return apiRequest<Song[]>(`/teams/${encodeURIComponent(teamId)}/songs/reorder`, {
    method: "PATCH", body: { songIds }, ...options,
  });
}

export interface CreateSongInput {
  title: string;
  singer: string;
}

/**
 * POST /teams/:teamId/songs. 소속 팀은 **경로로만** 정해진다(본문에 teamId가 없다 = 곡의 팀 이동 불가).
 * 같은 팀에 제목+가수가 같은 곡이 있으면 409.
 */
export function createSong(
  teamId: string,
  input: CreateSongInput,
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<Song> {
  return apiRequest<Song>(`/teams/${encodeURIComponent(teamId)}/songs`, { method: "POST", body: input, ...options });
}

export interface UpdateSongInput {
  title?: string;
  singer?: string;
}

/**
 * PATCH /songs/:id. 제목·가수만 바꾼다.
 *
 * 연결된 유튜브 URL과 앨범 커버는 유지한다.
 */
export function updateSong(
  id: string,
  input: UpdateSongInput,
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<Song> {
  return apiRequest<Song>(`/songs/${encodeURIComponent(id)}`, { method: "PATCH", body: input, ...options });
}

/**
 * GET /songs/:id/album-cover/candidates. 앨범 커버 후보 최대 5개 (PRD F010).
 *
 * **DB에 쓰지 않는 읽기 전용 호출**이지만 iTunes로 나가는 외부 호출이라
 * 프로세스 전체에서 분당 15회 예산을 공유한다(초과 시 429 + Retry-After).
 * 그래서 화면은 이 함수를 자동으로 부르지 않고 관리자가 버튼을 눌렀을 때만 부른다.
 *
 * 0건은 오류가 아니라 정상 응답(빈 배열 + 200)이다 — "애플 카탈로그에 없음"과
 * "검색 자체가 실패"를 화면이 구분해서 안내해야 한다.
 */
export function fetchAlbumCoverCandidates(
  songId: string,
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<AlbumCoverCandidate[]> {
  return apiRequest<AlbumCoverCandidate[]>(`/songs/${encodeURIComponent(songId)}/album-cover/candidates`, options);
}

/**
 * PUT /songs/:id/album-cover. 고른 후보(또는 직접 입력한 주소)를 반영한다.
 *
 * 서버가 호스트 allowlist(`is1-ssl.mzstatic.com`)·경로 형태(`…/600x600bb.jpg`)·길이를 검사하고
 * 실패하면 400을 준다. 화면은 같은 규칙으로 먼저 걸러 "왜 거부됐는지"를 알려 준다.
 */
export function updateAlbumCover(
  songId: string,
  url: string,
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<Song> {
  return apiRequest<Song>(`/songs/${encodeURIComponent(songId)}/album-cover`, { method: "PUT", body: { url }, ...options });
}

/** 미러링: apps/api/src/album-cover/album-cover-auto-fill.service.ts `AutoFillItem` */
export type AutoFillStatus = "filled" | "skipped" | "no_result" | "error";

export interface AutoFillItem {
  songId: string;
  status: AutoFillStatus;
  /** 반영한 커버 주소(600x600). `filled`일 때만 값이 있다 */
  albumCoverUrl: string | null;
  /** 커버를 가져온 트랙·가수·앨범. 곡과 맞는지 사람이 확인하는 근거다 */
  trackName: string | null;
  artistName: string | null;
  collectionName: string | null;
  /** 곡 제목과 가수가 모두 맞으면 true. false인 반영은 틀렸을 가능성이 커서 확인이 필요하다 */
  matched: boolean;
  /** `skipped`·`no_result`·`error`의 이유 */
  message: string | null;
}

/** 미러링: apps/api/src/album-cover/album-cover-auto-fill.service.ts `AutoFillResponse` */
export interface AutoFillResponse {
  items: AutoFillItem[];
  /** 호출 상한에 걸려 남은 곡을 처리하지 않고 멈췄는지. 끝까지 처리했으면 null */
  stopped: "rate_limit" | null;
  /** `stopped`일 때, 몇 초 뒤에 이어서 보내면 되는지 */
  retryAfterSeconds: number | null;
}

/**
 * POST /album-cover/auto-fill. 앨범 커버가 없는 곡을 iTunes에서 검색해 채운다.
 *
 * 한 번에 최대 10곡이고(서버 상한), iTunes 호출이 분당 15회로 묶여 있어 상한에 걸리면 `stopped`와 기다릴 시간을 준다.
 * 곡마다 외부 검색을 하므로 타임아웃은 넉넉히 잡는다.
 */
export function autoFillAlbumCovers(
  songIds: string[],
  options: Pick<ApiRequestOptions, "signal"> = {},
): Promise<AutoFillResponse> {
  return apiRequest<AutoFillResponse>("/album-cover/auto-fill", {
    method: "POST",
    body: { songIds },
    timeoutMs: 60_000,
    ...options,
  });
}

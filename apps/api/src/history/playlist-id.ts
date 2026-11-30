/**
 * 입력(링크 또는 재생목록 번호)에서 유튜브 재생목록 번호를 뽑는다.
 *
 * **링크를 열어 보지 않는다.** 번호만 뽑아 유튜브 API에 물으므로, 사용자가 넣은 주소로 서버가 요청을 보내는 일이 없다
 * (SSRF 경로 없음). 호스트는 유튜브 도메인만 인정한다.
 *
 * 읽을 수 있는 번호만 받는다:
 *  - `PL…` 일반 재생목록, `UU…` 채널 업로드 목록, `OLAK5uy_…` 앨범 재생목록
 *  - 자동 생성 믹스(`RD…`), 나중에 볼 영상(`WL`), 좋아요(`LL`)는 API 키로 읽을 수 없어 거절한다
 */
const PLAYLIST_ID_PATTERN = /^(PL|UU|OLAK5uy_)[A-Za-z0-9_-]{10,60}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
]);

export function parsePlaylistId(input: string): string | null {
  const text = input.trim();
  if (!text) return null;

  // 번호만 붙여 넣은 경우
  if (PLAYLIST_ID_PATTERN.test(text)) return text;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;

  const id = url.searchParams.get('list');
  return id && PLAYLIST_ID_PATTERN.test(id) ? id : null;
}

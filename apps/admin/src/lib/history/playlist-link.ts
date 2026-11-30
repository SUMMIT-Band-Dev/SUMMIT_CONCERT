// 서버 apps/api/src/history/playlist-id.ts와 같은 규칙으로 입력을 먼저 거른다(서버가 최종 판단을 다시 한다).
const PLAYLIST_ID_PATTERN = /^(PL|UU|OLAK5uy_)[A-Za-z0-9_-]{10,60}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);

export const PLAYLIST_LINK_MESSAGES = {
  required: "재생목록 링크를 입력해 주세요.",
  invalid: "유튜브 재생목록 링크를 입력해 주세요. 주소에 list= 로 시작하는 재생목록 번호가 있어야 합니다.",
  tooLong: "재생목록 링크는 500자 이하로 입력해 주세요.",
} as const;

/** 링크(또는 재생목록 번호)에서 재생목록 번호를 뽑는다. 읽을 수 없으면 null */
export function parsePlaylistId(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  if (PLAYLIST_ID_PATTERN.test(text)) return text;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
    const id = url.searchParams.get("list");
    return id && PLAYLIST_ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** 입력 오류 문구. 올바르면 null */
export function validatePlaylistLink(input: string): string | null {
  const text = input.trim();
  if (!text) return PLAYLIST_LINK_MESSAGES.required;
  if (text.length > 500) return PLAYLIST_LINK_MESSAGES.tooLong;
  return parsePlaylistId(text) ? null : PLAYLIST_LINK_MESSAGES.invalid;
}

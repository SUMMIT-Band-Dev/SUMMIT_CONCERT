// 홍보 영상 링크 → 썸네일 주소. 어드민 apps/admin/src/lib/promo/promo-video.ts와 같은 규칙이다(두 앱이 코드를 공유하지 않아 따로 둔다).
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/** 유튜브 영상 링크에서 영상 번호(11자)를 뽑는다. 영상 링크가 아니거나(재생목록·채널 등) 유튜브가 아니면 null */
export function getYoutubeVideoId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();

  let candidate: string | null = null;
  if (host === "youtu.be") {
    candidate = url.pathname.split("/")[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === "/watch") candidate = url.searchParams.get("v");
    else {
      const [, kind, id] = url.pathname.split("/");
      if (kind === "shorts" || kind === "embed" || kind === "live") candidate = id ?? null;
    }
  }
  return candidate && VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
}

/** 유튜브 영상 링크의 썸네일 주소(16:9로 잘라 쓰는 hqdefault). 영상 링크가 아니면 null */
export function getYoutubeThumbnailUrl(input: string): string | null {
  const id = getYoutubeVideoId(input);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

// 홍보 영상 링크의 화면 쪽 로직(입력 규칙·요청 본문·유튜브 썸네일). 컴포넌트 렌더 테스트 환경이 없어 판단은 여기에 두고 테스트한다.
// 서버 apps/api/src/concert-content/dto/update-concert-content.dto.ts `UpdatePromoVideosDto`와 같은 규칙이다.
import { z } from "zod";
import { optionalHttpsUrl } from "@/lib/concert-content/content-rules";
import type { Concert } from "@/lib/api/types";

/** 홍보 영상 칸 수. 공개 사이트도 2칸으로 그린다 */
export const PROMO_VIDEO_COUNT = 2;

export const promoVideosSchema = z.object({
  promoVideo1Url: optionalHttpsUrl,
  promoVideo2Url: optionalHttpsUrl,
});
export type PromoVideosFormValues = z.infer<typeof promoVideosSchema>;

/** 서버 응답 → 폼 값. 비어 있는 칸은 빈 문자열이다(구 API 응답에 필드가 없어도 빈 칸으로 본다) */
export function toPromoFormValues(concert: Pick<Concert, "promoVideo1Url" | "promoVideo2Url">): PromoVideosFormValues {
  return { promoVideo1Url: concert.promoVideo1Url ?? "", promoVideo2Url: concert.promoVideo2Url ?? "" };
}

/** 폼 값 → 요청 본문. 앞뒤 공백을 지우며, 빈 문자열은 서버가 '비움'(NULL)으로 저장한다 */
export function toPromoPayload(values: PromoVideosFormValues): PromoVideosFormValues {
  return { promoVideo1Url: values.promoVideo1Url.trim(), promoVideo2Url: values.promoVideo2Url.trim() };
}

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * 유튜브 영상 링크에서 영상 번호(11자)를 뽑는다. 영상 링크가 아니거나(재생목록·채널 등) 유튜브가 아니면 null.
 * 공개 사이트 src/lib/promo-video.ts와 같은 규칙이다.
 */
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

/** 유튜브 영상 링크의 썸네일 주소. 영상 링크가 아니면 null */
export function getYoutubeThumbnailUrl(input: string): string | null {
  const id = getYoutubeVideoId(input);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

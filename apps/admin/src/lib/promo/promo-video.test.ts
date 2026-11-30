import { describe, expect, it } from "vitest";
import {
  getYoutubeThumbnailUrl,
  getYoutubeVideoId,
  PROMO_VIDEO_COUNT,
  promoVideosSchema,
  toPromoFormValues,
  toPromoPayload,
} from "./promo-video";

const ID = "dQw4w9WgXcQ";

describe("getYoutubeVideoId", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?v=${ID}&t=30s`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://music.youtube.com/watch?v=${ID}`],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube.com/live/${ID}`],
    [`  https://youtu.be/${ID}  `],
  ])("영상 번호를 뽑는다: %s", (input) => {
    expect(getYoutubeVideoId(input)).toBe(ID);
  });

  it.each([
    [""],
    ["안녕"],
    ["https://www.youtube.com/playlist?list=PLabcdefghij1234567890"],
    ["https://www.youtube.com/@summit"],
    ["https://www.youtube.com/watch"],
    ["https://www.youtube.com/watch?v=short"],
    [`https://evil.example.com/watch?v=${ID}`],
    [`https://youtube.com.evil.example.com/watch?v=${ID}`],
    [`https://notyoutu.be/${ID}`],
    [`ftp://youtu.be/${ID}`],
    ["https://vimeo.com/123456789"],
  ])("영상 링크가 아니면 null이다: %s", (input) => {
    expect(getYoutubeVideoId(input)).toBeNull();
  });
});

describe("getYoutubeThumbnailUrl", () => {
  it("유튜브 영상 링크는 썸네일 주소를, 아니면 null을 돌려준다", () => {
    expect(getYoutubeThumbnailUrl(`https://youtu.be/${ID}`)).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
    expect(getYoutubeThumbnailUrl("https://vimeo.com/123456789")).toBeNull();
    expect(getYoutubeThumbnailUrl("")).toBeNull();
  });
});

describe("promoVideosSchema", () => {
  it("https 링크와 빈 값을 받는다", () => {
    expect(promoVideosSchema.safeParse({ promoVideo1Url: `https://youtu.be/${ID}`, promoVideo2Url: "" }).success).toBe(true);
    expect(promoVideosSchema.safeParse({ promoVideo1Url: "", promoVideo2Url: "" }).success).toBe(true);
  });

  it("http·javascript·글자만·사용자 정보 포함 링크는 거절한다", () => {
    for (const bad of ["http://example.com/v", "javascript:alert(1)", "영상", "https://user:pw@example.com/v"]) {
      expect(promoVideosSchema.safeParse({ promoVideo1Url: bad, promoVideo2Url: "" }).success).toBe(false);
      expect(promoVideosSchema.safeParse({ promoVideo1Url: "", promoVideo2Url: bad }).success).toBe(false);
    }
  });
});

describe("폼 값 ↔ 요청 본문", () => {
  it("서버 값이 없으면(null·구 API 응답) 빈 문자열로 채운다", () => {
    expect(toPromoFormValues({ promoVideo1Url: null, promoVideo2Url: "https://youtu.be/x" })).toEqual({
      promoVideo1Url: "",
      promoVideo2Url: "https://youtu.be/x",
    });
    expect(toPromoFormValues({} as never)).toEqual({ promoVideo1Url: "", promoVideo2Url: "" });
  });

  it("요청 본문은 앞뒤 공백을 지운다(빈 값은 빈 문자열 그대로 — 서버가 NULL로 저장)", () => {
    expect(toPromoPayload({ promoVideo1Url: "  https://youtu.be/x  ", promoVideo2Url: "   " })).toEqual({
      promoVideo1Url: "https://youtu.be/x",
      promoVideo2Url: "",
    });
  });

  it("홍보 영상은 2칸이다", () => {
    expect(PROMO_VIDEO_COUNT).toBe(2);
  });
});

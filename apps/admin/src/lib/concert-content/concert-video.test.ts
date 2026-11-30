import { describe, expect, it } from "vitest";
import { checkPosterVideoFile, detectVideoFormat, POSTER_VIDEO_MAX_BYTES, POSTER_VIDEO_MESSAGES } from "./concert-video";

const ascii = (text: string) => Array.from(text).map((char) => char.charCodeAt(0));
const mp4 = () => new Uint8Array([0, 0, 0, 0x18, ...ascii("ftypisom"), ...new Array(16).fill(0)]);
const ebml = (docType: string) => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0x82, 0x84, ...ascii(docType), 0, 0, 0, 0]);
const fileOf = (bytes: Uint8Array, name = "poster.mp4") => new File([bytes as BlobPart], name, { type: "video/mp4" });

describe("detectVideoFormat", () => {
  it("MP4(ftyp)와 WebM(EBML + webm)을 판별한다", () => {
    expect(detectVideoFormat(mp4())).toBe("mp4");
    expect(detectVideoFormat(ebml("webm"))).toBe("webm");
  });

  it("같은 EBML 헤더의 matroska, 이미지, 너무 짧은 바이트는 거부한다", () => {
    expect(detectVideoFormat(ebml("matroska"))).toBeNull();
    expect(detectVideoFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(detectVideoFormat(new Uint8Array(ascii("ftyp")))).toBeNull();
    expect(detectVideoFormat(new Uint8Array())).toBeNull();
  });
});

describe("checkPosterVideoFile", () => {
  it("올바른 MP4·WebM은 통과한다", async () => {
    await expect(checkPosterVideoFile(fileOf(mp4()))).resolves.toEqual({ format: "mp4", error: null });
    await expect(checkPosterVideoFile(fileOf(ebml("webm"), "a.webm"))).resolves.toEqual({ format: "webm", error: null });
  });

  it("빈 파일·형식 불가·용량 초과를 문구와 함께 거부한다", async () => {
    await expect(checkPosterVideoFile(fileOf(new Uint8Array()))).resolves.toEqual({ format: null, error: POSTER_VIDEO_MESSAGES.required });
    await expect(checkPosterVideoFile(fileOf(new Uint8Array(ascii("텍스트 파일입니다 텍스트 파일입니다")))))
      .resolves.toEqual({ format: null, error: POSTER_VIDEO_MESSAGES.unsupported });
    const big = { size: POSTER_VIDEO_MAX_BYTES + 1, slice: () => new Blob([]) } as unknown as File;
    await expect(checkPosterVideoFile(big)).resolves.toEqual({ format: null, error: POSTER_VIDEO_MESSAGES.tooLarge });
  });

  it("확장자가 mp4여도 내용이 이미지면 거부한다", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(8).fill(0)]);
    await expect(checkPosterVideoFile(fileOf(png, "fake.mp4"))).resolves.toMatchObject({ error: POSTER_VIDEO_MESSAGES.unsupported });
  });
});

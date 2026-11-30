import { describe, expect, it } from "vitest";
import type { AutoFillItem } from "@/lib/api/songs";
import {
  AUTO_FILL_CHUNK_SIZE,
  AUTO_FILL_WAIT_MARGIN_SECONDS,
  describeMatch,
  removeProcessed,
  resultRank,
  takeNextChunk,
  tallyAutoFill,
  waitSeconds,
} from "./album-cover-auto-fill";

function item(overrides: Partial<AutoFillItem> = {}): AutoFillItem {
  return {
    songId: "1",
    status: "filled",
    albumCoverUrl: "https://is1-ssl.mzstatic.com/image/x/600x600bb.jpg",
    trackName: "Happy",
    artistName: "DAY6",
    collectionName: "Happy - Single",
    matched: true,
    message: null,
    ...overrides,
  };
}

describe("takeNextChunk · removeProcessed", () => {
  it("앞에서부터 정해진 수만큼 꺼내고 큐는 바꾸지 않는다", () => {
    const queue = ["1", "2", "3", "4", "5", "6", "7"];
    expect(takeNextChunk(queue)).toEqual(["1", "2", "3", "4", "5"]);
    expect(takeNextChunk(queue, 2)).toEqual(["1", "2"]);
    expect(queue).toHaveLength(7);
    expect(takeNextChunk(["1"])).toEqual(["1"]);
    expect(takeNextChunk([])).toEqual([]);
    expect(AUTO_FILL_CHUNK_SIZE).toBeLessThanOrEqual(10);
  });

  it("잘못된 크기는 거부한다", () => {
    expect(() => takeNextChunk(["1"], 0)).toThrow(RangeError);
    expect(() => takeNextChunk(["1"], 1.5)).toThrow(RangeError);
  });

  it("처리된 곡만 큐에서 빼고 남은 곡은 순서를 유지한다(호출 상한으로 중간에 멈춘 경우)", () => {
    const queue = ["1", "2", "3", "4", "5", "6"];
    const processed = [item({ songId: "1" }), item({ songId: "2", status: "skipped" })];
    expect(removeProcessed(queue, processed)).toEqual(["3", "4", "5", "6"]);
    expect(removeProcessed(queue, [])).toEqual(queue);
  });
});

describe("waitSeconds", () => {
  it("서버가 알려 준 시간에 여유를 더한다", () => {
    expect(waitSeconds(30)).toBe(30 + AUTO_FILL_WAIT_MARGIN_SECONDS);
    expect(waitSeconds(12.2)).toBe(13 + AUTO_FILL_WAIT_MARGIN_SECONDS);
  });

  it("값이 없거나 이상하면 1분으로 본다", () => {
    for (const value of [null, 0, -5, Number.NaN]) expect(waitSeconds(value)).toBe(60 + AUTO_FILL_WAIT_MARGIN_SECONDS);
  });
});

describe("tallyAutoFill · resultRank", () => {
  it("맞는 커버·확인 필요·건너뜀·결과 없음·실패를 센다", () => {
    const items = [
      item({ songId: "1" }),
      item({ songId: "2", matched: false }),
      item({ songId: "3", status: "skipped", albumCoverUrl: null }),
      item({ songId: "4", status: "no_result", albumCoverUrl: null }),
      item({ songId: "5", status: "error", albumCoverUrl: null }),
      item({ songId: "6", matched: false }),
    ];
    expect(tallyAutoFill(items)).toEqual({ filled: 1, needsCheck: 2, skipped: 1, noResult: 1, failed: 1 });
    expect(tallyAutoFill([])).toEqual({ filled: 0, needsCheck: 0, skipped: 0, noResult: 0, failed: 0 });
  });

  it("사람이 먼저 볼 것(확인 필요)이 앞에 오도록 정렬 우선순위를 준다", () => {
    const check = item({ matched: false });
    const failed = item({ status: "error" });
    const noResult = item({ status: "no_result" });
    const ok = item();
    const skipped = item({ status: "skipped" });
    const sorted = [skipped, ok, noResult, failed, check].sort((a, b) => resultRank(a) - resultRank(b));
    expect(sorted).toEqual([check, noResult, failed, ok, skipped].sort((a, b) => resultRank(a) - resultRank(b)));
    expect(resultRank(check)).toBeLessThan(resultRank(failed));
    expect(resultRank(failed)).toBeLessThan(resultRank(ok));
    expect(resultRank(ok)).toBeLessThan(resultRank(skipped));
  });
});

describe("describeMatch", () => {
  it("트랙 — 가수 · 앨범 순으로 잇고 빈 부분은 뺀다", () => {
    expect(describeMatch(item())).toBe("Happy — DAY6 · Happy - Single");
    expect(describeMatch(item({ collectionName: null }))).toBe("Happy — DAY6");
    expect(describeMatch(item({ artistName: null }))).toBe("Happy · Happy - Single");
    expect(describeMatch(item({ trackName: null, artistName: null, collectionName: null }))).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import type { AutoLinkItem } from "@/lib/api/youtube";
import { AUTO_LINK_CHUNK_SIZE, chunkIds, resultRank, stoppedMessage, tallyAutoLink } from "./auto-link";

const item = (status: AutoLinkItem["status"], titleMatched = false): AutoLinkItem => ({
  songId: "1",
  status,
  url: status === "linked" ? "https://www.youtube.com/watch?v=aaaaaaaaaaa" : null,
  videoTitle: null,
  channelTitle: null,
  titleMatched,
  message: null,
});

describe("chunkIds", () => {
  it("입력 순서를 유지하며 정해진 크기로 나눈다", () => {
    expect(chunkIds(["1", "2", "3", "4", "5", "6", "7"], 3)).toEqual([["1", "2", "3"], ["4", "5", "6"], ["7"]]);
  });
  it("크기를 주지 않으면 기본 크기로 나눈다", () => {
    const ids = Array.from({ length: AUTO_LINK_CHUNK_SIZE * 2 + 1 }, (_, index) => String(index));
    expect(chunkIds(ids).map((chunk) => chunk.length)).toEqual([AUTO_LINK_CHUNK_SIZE, AUTO_LINK_CHUNK_SIZE, 1]);
  });
  it("빈 목록은 빈 배열이고 입력을 바꾸지 않는다", () => {
    const ids = ["1", "2"];
    expect(chunkIds([])).toEqual([]);
    chunkIds(ids, 1);
    expect(ids).toEqual(["1", "2"]);
  });
  it.each([0, -1, 1.5, Number.NaN])("잘못된 크기 %s는 거부한다", (size) => {
    expect(() => chunkIds(["1"], size)).toThrow(RangeError);
  });
});

describe("tallyAutoLink", () => {
  it("상태별로 세고, 제목이 맞지 않는 연결은 확인 필요로 따로 센다", () => {
    expect(
      tallyAutoLink([
        item("linked", true),
        item("linked", true),
        item("linked", false),
        item("skipped"),
        item("no_result"),
        item("error"),
        item("error"),
      ]),
    ).toEqual({ linked: 2, needsCheck: 1, skipped: 1, noResult: 1, failed: 2 });
  });
  it("빈 결과는 모두 0이다", () => {
    expect(tallyAutoLink([])).toEqual({ linked: 0, needsCheck: 0, skipped: 0, noResult: 0, failed: 0 });
  });
});

describe("stoppedMessage", () => {
  it("멈춘 이유별 안내를 돌려주고 끝까지 처리했으면 null이다", () => {
    expect(stoppedMessage(null)).toBeNull();
    expect(stoppedMessage("quota")).toContain("검색 횟수");
    expect(stoppedMessage("key")).toContain("API 키");
  });
});

describe("resultRank", () => {
  it("확인 필요 → 실패·결과 없음 → 연결 → 건너뜀 순으로 정렬된다", () => {
    const ordered = [item("skipped"), item("linked", true), item("error"), item("linked", false), item("no_result")].sort(
      (a, b) => resultRank(a) - resultRank(b),
    );
    expect(ordered.map((entry) => `${entry.status}:${entry.titleMatched}`)).toEqual([
      "linked:false",
      "error:false",
      "no_result:false",
      "linked:true",
      "skipped:false",
    ]);
  });
});

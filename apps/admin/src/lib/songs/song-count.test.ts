import { describe, expect, it } from "vitest";
import { isExpectedSongCount } from "./song-count";

describe("팀 곡 수 확인", () => {
  it.each([4, 6])("%i곡은 기대한 곡 수다", (count) => {
    expect(isExpectedSongCount(count)).toBe(true);
  });
  it.each([0, 3, 5, 7])("%i곡은 경고 대상이다", (count) => {
    expect(isExpectedSongCount(count)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { formatDuration, moveId } from "./format";
import { PLAYLIST_LINK_MESSAGES, parsePlaylistId, validatePlaylistLink } from "./playlist-link";

const ID = "PLabcdefghij1234567890";

describe("formatDuration", () => {
  it.each([
    [185, "3:05"],
    [45, "0:45"],
    [3723, "1:02:03"],
    [600, "10:00"],
    [3600, "1:00:00"],
    [59.9, "0:59"],
  ])("%s초 → %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });

  it("모르거나 0 이하면 빈 문자열이다", () => {
    for (const value of [null, 0, -3, Number.NaN]) expect(formatDuration(value)).toBe("");
  });
});

describe("moveId", () => {
  it("한 칸 위·아래로 옮기고 원본은 바꾸지 않는다", () => {
    const ids = ["a", "b", "c"];
    expect(moveId(ids, "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveId(ids, "b", 1)).toEqual(["a", "c", "b"]);
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("맨 앞에서 위로, 맨 끝에서 아래로, 없는 id는 그대로 둔다", () => {
    const ids = ["a", "b", "c"];
    expect(moveId(ids, "a", -1)).toBe(ids);
    expect(moveId(ids, "c", 1)).toBe(ids);
    expect(moveId(ids, "x", 1)).toBe(ids);
  });
});

describe("재생목록 링크 검사", () => {
  it("유튜브 링크와 번호에서 재생목록 번호를 뽑는다", () => {
    expect(parsePlaylistId(`https://www.youtube.com/playlist?list=${ID}`)).toBe(ID);
    expect(parsePlaylistId(`https://www.youtube.com/watch?v=abc&list=${ID}&index=2`)).toBe(ID);
    expect(parsePlaylistId(`  ${ID}  `)).toBe(ID);
  });

  it.each([
    [""],
    ["안녕"],
    ["https://www.youtube.com/watch?v=abc"],
    [`https://evil.example.com/playlist?list=${ID}`],
    ["https://www.youtube.com/playlist?list=WL"],
    ["https://www.youtube.com/watch?v=abc&list=RDabcdefghij1234567890"],
  ])("읽을 수 없는 입력은 null이다: %s", (input) => {
    expect(parsePlaylistId(input)).toBeNull();
  });

  it("검사 문구: 비면 required, 길면 tooLong, 읽을 수 없으면 invalid, 올바르면 null", () => {
    expect(validatePlaylistLink("  ")).toBe(PLAYLIST_LINK_MESSAGES.required);
    expect(validatePlaylistLink("x".repeat(501))).toBe(PLAYLIST_LINK_MESSAGES.tooLong);
    expect(validatePlaylistLink("https://example.com")).toBe(PLAYLIST_LINK_MESSAGES.invalid);
    expect(validatePlaylistLink(`https://www.youtube.com/playlist?list=${ID}`)).toBeNull();
  });
});

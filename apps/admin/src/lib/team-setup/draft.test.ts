import { describe, expect, it } from "vitest";
import { slotBadge, swapSingerTitle, toTeamSetupRequest } from "./draft";
import type { ParsedDay } from "./cue-sheet";

const makeDays = (): ParsedDay[] => [
  {
    sheetName: "수요일",
    teams: [
      {
        label: "1팀",
        teamName: "팀",
        cell: "C7",
        slotCount: 4,
        songs: [
          { singer: "가수1", title: "제목1", cell: "D7" },
          { singer: "가수2", title: "제목2", cell: "D8" },
          { singer: "가수3", title: "제목3", cell: "D9" },
        ],
      },
    ],
  },
];

describe("팀 세팅 초안", () => {
  it("곡 하나를 바꾼 새 배열을 만들며 원본을 바꾸지 않는다", () => {
    const days = makeDays();
    const before = structuredClone(days);
    const changed = swapSingerTitle(days, 0, 0, 1);
    expect(changed).not.toBe(days);
    expect(changed[0].teams[0].songs[1]).toEqual({ singer: "제목2", title: "가수2", cell: "D8" });
    expect(changed[0].teams[0].songs[0]).toBe(days[0].teams[0].songs[0]);
    expect(days).toEqual(before);
    expect(swapSingerTitle(changed, 0, 0, 1)).toEqual(days);
  });
  it("팀 전체의 곡을 바꾸고 다른 팀·일차는 유지한다", () => {
    const days = makeDays();
    days.push({ sheetName: "목요일", teams: [] });
    const before = structuredClone(days);
    const changed = swapSingerTitle(days, 0, 0);
    expect(changed[0].teams[0].songs.map((song) => song.singer)).toEqual(["제목1", "제목2", "제목3"]);
    expect(changed[1]).toBe(days[1]);
    expect(days).toEqual(before);
  });
  it.each([
    [1, 0, undefined],
    [-1, 0, undefined],
    [0, 1, undefined],
    [0, -1, undefined],
    [0, 0, -1],
    [0, 0, 3],
  ])("범위 밖 인덱스는 원래 참조를 반환한다", (day, team, song) => {
    const days = makeDays();
    expect(swapSingerTitle(days, day!, team!, song)).toBe(days);
  });
  it("API 본문에서 시트명·label·셀 주소를 제거한다", () => {
    expect(toTeamSetupRequest(makeDays())).toEqual({
      days: [
        {
          teams: [
            {
              teamName: "팀",
              slotCount: 4,
              songs: [
                { singer: "가수1", title: "제목1" },
                { singer: "가수2", title: "제목2" },
                { singer: "가수3", title: "제목3" },
              ],
            },
          ],
        },
      ],
    });
  });
  it("곡 수/칸 수와 4·6칸 및 작성 수 일치 여부로 배지를 계산한다", () => {
    const team = makeDays()[0].teams[0];
    expect(slotBadge(team)).toEqual({ text: "3/4곡", warning: true });
    expect(slotBadge({ ...team, songs: [] })).toEqual({ text: "0/4곡", warning: true });
    expect(slotBadge({ ...team, slotCount: 3 })).toEqual({ text: "3/3곡", warning: true });
    const four = [...team.songs, team.songs[0]];
    expect(slotBadge({ ...team, songs: four })).toEqual({ text: "4/4곡", warning: false });
    expect(slotBadge({ ...team, slotCount: 6, songs: [...four, ...four.slice(0, 2)] })).toEqual({ text: "6/6곡", warning: false });
  });
});

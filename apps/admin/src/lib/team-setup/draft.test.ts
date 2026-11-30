import { describe, expect, it } from "vitest";
import {
  createDraft,
  updateTeamName,
  updateSong,
  swapSingerTitle,
  swapAllSingerTitle,
  addSong,
  removeSong,
  moveSong,
  setSlotCount,
  addTeam,
  removeTeam,
  moveTeam,
  moveTeamToDay,
  toTeamSetupRequest,
  slotBadge,
  normalizeKey,
  validateDraft,
  type Draft,
} from "./draft";
import type { ParsedDay } from "./cue-sheet";

const parsed = (): ParsedDay[] => [
  {
    sheetName: "수요일",
    teams: [
      {
        label: "1팀",
        teamName: "첫 팀",
        slotCount: 4,
        cell: "C7",
        songs: [
          { singer: "가수1", title: "제목1", cell: "D7", raw: null },
          { singer: "가수2", title: "제목2", cell: "D8", raw: null },
          { singer: "가수3", title: "제목3", cell: "D9", raw: null },
        ],
      },
      { label: "2팀", teamName: "둘 팀", slotCount: 4, cell: "C10", songs: [] },
    ],
  },
  { sheetName: "목요일", teams: [{ label: "1팀", teamName: "셋 팀", slotCount: 6, cell: "C7", songs: [] }] },
];
const makeDraft = () => createDraft(parsed());
function editAndCheck(edit: (draft: Draft) => Draft): Draft {
  const draft = makeDraft();
  const before = structuredClone(draft);
  const next = edit(draft);
  expect(next).not.toBe(draft);
  expect(draft).toEqual(before);
  return next;
}

describe("팀 세팅 고정 키 초안 편집", () => {
  it("전체 바꾸기는 모든 팀의 모든 곡에서 가수·제목을 맞바꾸고 두 번 하면 원래대로 돌아온다", () => {
    const all = editAndCheck((draft) => swapAllSingerTitle(draft));
    expect(all[0].teams[0].songs.map((song) => [song.singer, song.title])).toEqual([
      ["제목1", "가수1"],
      ["제목2", "가수2"],
      ["제목3", "가수3"],
    ]);
    expect(all[0].teams[0].songs[0]).toMatchObject({ key: "song-0-0-0", cell: "D7", raw: null });
    expect(swapAllSingerTitle(all)).toEqual(makeDraft());
  });
  it("전체 바꾸기는 곡이 하나도 없으면 입력을 그대로 돌려준다", () => {
    const empty = makeDraft().map((day) => ({ ...day, teams: day.teams.map((team) => ({ ...team, songs: [] })) }));
    expect(swapAllSingerTitle(empty)).toBe(empty);
  });
  it("파싱 인덱스로 고정 키를 만들고 원문·셀을 유지한 복사본을 반환한다", () => {
    const days = parsed();
    const before = structuredClone(days);
    const draft = createDraft(days);
    expect(draft[0].key).toBe("day-0");
    expect(draft[1].teams[0].key).toBe("team-1-0");
    expect(draft[0].teams[0].songs.map((song) => song.key)).toEqual(["song-0-0-0", "song-0-0-1", "song-0-0-2"]);
    draft[0].teams[0].songs[0].title = "편집";
    expect(days).toEqual(before);
  });
  it("팀명은 입력한 공백 그대로 보관한다", () => {
    expect(editAndCheck((draft) => updateTeamName(draft, "team-0-0", "  바꾼  팀 "))[0].teams[0].teamName).toBe("  바꾼  팀 ");
  });
  it("곡의 가수·제목을 키로 찾아 입력값 그대로 갱신한다", () => {
    expect(editAndCheck((draft) => updateSong(draft, "song-0-0-1", "singer", " 새 가수 "))[0].teams[0].songs[1].singer).toBe(" 새 가수 ");
    expect(editAndCheck((draft) => updateSong(draft, "song-0-0-1", "title", "새 제목"))[0].teams[0].songs[1].title).toBe("새 제목");
  });
  it("곡 하나·팀 전체를 교환하며 키·셀·원문을 유지한다", () => {
    const one = editAndCheck((draft) => swapSingerTitle(draft, "team-0-0", "song-0-0-1"));
    expect(one[0].teams[0].songs[1]).toEqual({ key: "song-0-0-1", singer: "제목2", title: "가수2", cell: "D8", raw: null });
    expect(one[0].teams[0].songs[0].singer).toBe("가수1");
    expect(editAndCheck((draft) => swapSingerTitle(draft, "team-0-0"))[0].teams[0].songs.map((song) => song.singer)).toEqual([
      "제목1",
      "제목2",
      "제목3",
    ]);
  });
  it("새 곡은 전달된 키로 끝에 추가하고 칸 수가 부족할 때만 늘린다", () => {
    const next = editAndCheck((draft) => addSong(draft, "team-0-0", "new-song-one"));
    expect(next[0].teams[0].songs.at(-1)).toEqual({ key: "new-song-one", singer: "", title: "", cell: null, raw: null });
    expect(next[0].teams[0].slotCount).toBe(4);
    const more = addSong(next, "team-0-0", "new-song-two");
    expect(more[0].teams[0].slotCount).toBe(5);
    expect(next[0].teams[0].songs).toHaveLength(4);
  });
  it("곡 삭제는 다른 곡의 키·순서와 곡 개수를 유지한다", () => {
    const team = editAndCheck((draft) => removeSong(draft, "song-0-0-1"))[0].teams[0];
    expect(team.songs.map((song) => song.key)).toEqual(["song-0-0-0", "song-0-0-2"]);
    expect(team.slotCount).toBe(4);
  });
  it("곡을 팀 안에서 양방향으로 이동한다", () => {
    expect(
      editAndCheck((draft) => moveSong(draft, "team-0-0", "song-0-0-0", "song-0-0-2"))[0].teams[0].songs.map((song) => song.title),
    ).toEqual(["제목2", "제목3", "제목1"]);
    expect(
      editAndCheck((draft) => moveSong(draft, "team-0-0", "song-0-0-2", "song-0-0-0"))[0].teams[0].songs.map((song) => song.title),
    ).toEqual(["제목3", "제목1", "제목2"]);
  });
  it("곡 개수는 검증 전에 입력값 그대로 저장한다", () => {
    expect(editAndCheck((draft) => setSlotCount(draft, "team-0-0", 0.5))[0].teams[0].slotCount).toBe(0.5);
  });
  it("새 팀은 전달된 키로 일차 끝에 추가한다", () => {
    expect(editAndCheck((draft) => addTeam(draft, "day-1", "new-team"))[1].teams.at(-1)).toEqual({
      key: "new-team",
      label: null,
      teamName: "",
      slotCount: 4,
      cell: null,
      songs: [],
    });
  });
  it("팀 삭제는 그 팀의 곡도 초안에서 제거한다", () => {
    expect(editAndCheck((draft) => removeTeam(draft, "team-0-0"))[0].teams.map((team) => team.key)).toEqual(["team-0-1"]);
  });
  it("팀을 일차 안에서 이동하며 다른 일차는 그대로 둔다", () => {
    const next = editAndCheck((draft) => moveTeam(draft, "day-0", "team-0-1", "team-0-0"));
    expect(next[0].teams.map((team) => team.key)).toEqual(["team-0-1", "team-0-0"]);
    expect(next[1].teams[0].key).toBe("team-1-0");
  });
  it("일차 이동은 고정 키와 곡을 보존해 대상 일차 끝에 붙인다", () => {
    const next = editAndCheck((draft) => moveTeamToDay(draft, "team-0-0", "day-1"));
    expect(next[0].teams.map((team) => team.key)).toEqual(["team-0-1"]);
    expect(next[1].teams.map((team) => team.key)).toEqual(["team-1-0", "team-0-0"]);
    expect(next[1].teams[1].songs[0].key).toBe("song-0-0-0");
  });
  const missing: Array<[string, (draft: Draft) => Draft]> = [
    ["팀명", (d) => updateTeamName(d, "없음", "이름")],
    ["곡", (d) => updateSong(d, "없음", "title", "곡")],
    ["팀 교환", (d) => swapSingerTitle(d, "없음")],
    ["곡 교환", (d) => swapSingerTitle(d, "team-0-0", "없음")],
    ["곡 추가", (d) => addSong(d, "없음", "새 곡")],
    ["곡 삭제", (d) => removeSong(d, "없음")],
    ["곡 이동 팀", (d) => moveSong(d, "없음", "a", "b")],
    ["곡 이동 대상", (d) => moveSong(d, "team-0-0", "song-0-0-0", "없음")],
    ["곡 같은 위치", (d) => moveSong(d, "team-0-0", "song-0-0-0", "song-0-0-0")],
    ["곡 개수", (d) => setSlotCount(d, "없음", 4)],
    ["팀 추가", (d) => addTeam(d, "없음", "새 팀")],
    ["팀 삭제", (d) => removeTeam(d, "없음")],
    ["팀 이동 일차", (d) => moveTeam(d, "없음", "a", "b")],
    ["팀 이동 대상", (d) => moveTeam(d, "day-0", "team-0-0", "없음")],
    ["팀 같은 위치", (d) => moveTeam(d, "day-0", "team-0-0", "team-0-0")],
    ["일차 이동 팀", (d) => moveTeamToDay(d, "없음", "day-1")],
    ["일차 이동 대상", (d) => moveTeamToDay(d, "team-0-0", "없음")],
    ["동일 일차", (d) => moveTeamToDay(d, "team-0-0", "day-0")],
  ];
  it.each(missing)("%s 대상이 없거나 이동하지 않으면 같은 참조를 돌려준다", (_name, edit) => {
    const draft = makeDraft();
    const before = structuredClone(draft);
    expect(edit(draft)).toBe(draft);
    expect(draft).toEqual(before);
  });
  it("전송할 때만 공백을 정리하고 편집 전용 필드는 모두 제거한다", () => {
    let draft = createDraft([parsed()[0]]);
    draft = removeTeam(draft, "team-0-1");
    draft = updateTeamName(draft, "team-0-0", "  Team\n 이름 ");
    draft = updateSong(draft, "song-0-0-0", "singer", " 가수  이름 ");
    draft = updateSong(draft, "song-0-0-0", "title", " 곡\n 제목 ");
    expect(toTeamSetupRequest(draft)).toEqual({
      days: [
        {
          teams: [
            {
              teamName: "Team 이름",
              slotCount: 4,
              songs: [
                { singer: "가수 이름", title: "곡 제목" },
                { singer: "가수2", title: "제목2" },
                { singer: "가수3", title: "제목3" },
              ],
            },
          ],
        },
      ],
    });
    expect(draft[0].teams[0].teamName).toBe("  Team\n 이름 ");
  });
  it("곡 수·칸 수 배지는 T5와 같은 규칙이다", () => {
    const team = makeDraft()[0].teams[0];
    expect(slotBadge({ ...team, slotCount: Number.NaN })).toEqual({ text: "3/?곡", warning: true });
    expect(slotBadge(team)).toEqual({ text: "3/4곡", warning: true });
    expect(slotBadge({ ...team, songs: [] })).toEqual({ text: "0/4곡", warning: true });
    expect(slotBadge({ ...team, slotCount: 3 })).toEqual({ text: "3/3곡", warning: true });
    const songs = [...team.songs, team.songs[0]];
    expect(slotBadge({ ...team, songs })).toEqual({ text: "4/4곡", warning: false });
    expect(slotBadge({ ...team, slotCount: 6, songs: [...songs, ...songs.slice(0, 2)] })).toEqual({ text: "6/6곡", warning: false });
  });
});

describe("초안 검증", () => {
  it("문제가 없거나 곡이 미작성인 팀은 통과하고 입력을 바꾸지 않는다", () => {
    const draft = makeDraft();
    const before = structuredClone(draft);
    expect(validateDraft(draft)).toEqual([]);
    expect(draft).toEqual(before);
    expect(normalizeKey("  한글  BAND\n 이름 ".normalize("NFD"))).toBe("한글 band 이름");
  });
  it("빈 일차와 팀 수 상한은 일차 문제로 보고한다", () => {
    const draft = makeDraft();
    draft[0].teams = [];
    draft[1].teams = Array.from({ length: 31 }, (_, i) => ({ ...draft[1].teams[0], key: `team-${i}`, teamName: `팀 ${i}` }));
    expect(validateDraft(draft)).toEqual([
      {
        dayKey: "day-0",
        teamKey: null,
        songKey: null,
        cell: null,
        field: "day",
        message: "팀이 없는 일차입니다. 팀을 추가하거나 다른 일차의 팀을 옮겨 주세요.",
      },
      { dayKey: "day-1", teamKey: null, songKey: null, cell: null, field: "day", message: "일차별 팀은 30개까지 입력할 수 있습니다." },
    ]);
  });
  it("일차·팀·곡 순으로 필수값·길이·중복·칸 수·원문 문제를 표 순서대로 모은다", () => {
    const draft = makeDraft();
    draft[0].teams[0].teamName = " ";
    draft[0].teams[0].songs = [];
    const longName = "가".repeat(101);
    draft[0].teams[1].teamName = longName;
    const team = draft[1].teams[0];
    team.teamName = longName;
    team.slotCount = 0;
    team.songs = [
      { key: "raw", singer: "", title: "", raw: "기린- 쏜애플", cell: "D2" },
      { key: "empty", singer: " ", title: " ", raw: null, cell: null },
      { key: "long", singer: "가".repeat(101), title: "곡".repeat(201), raw: null, cell: "D4" },
      { key: "dup", singer: "가".repeat(101), title: "곡".repeat(201), raw: null, cell: "D5" },
    ];
    expect(validateDraft(draft).map((issue) => issue.message)).toEqual([
      "팀 이름을 입력해 주세요.",
      "팀 이름은 100자를 넘을 수 없습니다.",
      "팀 이름은 100자를 넘을 수 없습니다.",
      `팀 이름이 중복되었습니다: ${longName}`,
      "곡 개수는 1~12 사이로 입력해 주세요.",
      "곡 개수보다 작성된 곡이 많습니다. 곡 개수를 늘리거나 곡을 삭제해 주세요.",
      "엑셀 곡명 형식을 확인해 가수와 제목을 입력해 주세요. (원문: 기린- 쏜애플)",
      "가수를 입력해 주세요.",
      "곡 제목을 입력해 주세요.",
      "같은 팀에 중복된 곡이 있습니다:  - ",
      "가수는 100자를 넘을 수 없습니다.",
      "곡 제목은 200자를 넘을 수 없습니다.",
      "가수는 100자를 넘을 수 없습니다.",
      "곡 제목은 200자를 넘을 수 없습니다.",
      `같은 팀에 중복된 곡이 있습니다: ${"가".repeat(101)} - ${"곡".repeat(201)}`,
    ]);
    expect(validateDraft(draft).find((issue) => issue.songKey === "raw")).toEqual({
      dayKey: "day-1",
      teamKey: "team-1-0",
      songKey: "raw",
      cell: "D2",
      field: "song",
      message: "엑셀 곡명 형식을 확인해 가수와 제목을 입력해 주세요. (원문: 기린- 쏜애플)",
    });
  });
  it("문제마다 가리키는 입력란(field)을 알려 준다", () => {
    const draft = makeDraft();
    draft[0].teams[0].teamName = "";
    draft[0].teams[0].slotCount = 2;
    draft[0].teams[0].songs[0].singer = "";
    draft[0].teams[0].songs[1].title = "";
    expect(validateDraft(draft).map((issue) => issue.field)).toEqual(["teamName", "slotCount", "singer", "title"]);
  });
  it("일차를 넘는 팀명과 같은 팀의 곡 중복을 NFC·공백·대소문자로 비교한다", () => {
    const draft = makeDraft();
    draft[0].teams[0].teamName = "한글  BAND";
    draft[1].teams[0].teamName = " 한글 band ".normalize("NFD");
    draft[0].teams[0].songs = [
      { key: "a", singer: "가수 BAND", title: "한글 곡", cell: "D1", raw: null },
      { key: "b", singer: " 가수  band ".normalize("NFD"), title: " 한글\n 곡 ".normalize("NFD"), cell: "D2", raw: null },
    ];
    const issues = validateDraft(draft);
    expect(issues).toHaveLength(2);
    expect(issues[0]).toMatchObject({ dayKey: "day-0", songKey: "b", cell: "D2" });
    expect(issues[0].message).toContain("같은 팀에 중복된 곡이 있습니다:");
    expect(issues[1]).toMatchObject({ dayKey: "day-1", teamKey: "team-1-0", cell: "C7" });
    expect(issues[1].message).toContain("팀 이름이 중복되었습니다:");
  });
  it.each([0, 13, 1.5, Number.NaN, Infinity])("잘못된 칸 수 %s를 거부한다", (value) => {
    const draft = makeDraft();
    draft[0].teams[1].slotCount = value;
    expect(validateDraft(draft).map((issue) => issue.message)).toEqual(["곡 개수는 1~12 사이로 입력해 주세요."]);
  });
  it("길이는 공백 정리 후 검사하고 상한 경계는 허용한다", () => {
    const draft = createDraft([parsed()[0]]);
    draft[0].teams = [draft[0].teams[0]];
    const team = draft[0].teams[0];
    team.teamName = ` ${"팀".repeat(100)} `;
    team.songs = [{ ...team.songs[0], singer: ` ${"가".repeat(100)} `, title: ` ${"곡".repeat(200)} ` }];
    expect(validateDraft(draft)).toEqual([]);
  });
  it("원문이 남아 있어도 가수·제목을 고치면 문제는 사라진다", () => {
    let draft = makeDraft();
    draft[0].teams[0].songs = [{ key: "raw", singer: "", title: "", raw: "원문", cell: "D2" }];
    draft = updateSong(draft, "raw", "singer", "가수");
    expect(validateDraft(draft).map((issue) => issue.message)).toEqual(["곡 제목을 입력해 주세요."]);
    draft = updateSong(draft, "raw", "title", "제목");
    expect(validateDraft(draft)).toEqual([]);
  });
});

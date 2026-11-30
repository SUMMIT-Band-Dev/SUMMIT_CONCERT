import { describe, expect, it } from "vitest";
import { parseCueSheet, toCellAddress, type CueSheetCell } from "./cue-sheet";
import { TEAM_SETUP_LIMITS } from "./limits";

const header = ["순서", null, "팀명", "곡명 (음악가 - 곡 이름)"];
const parse = (data: CueSheetCell[][]) => parseCueSheet([{ sheet: "1일차", data }]);

describe("큐시트 파싱", () => {
  it("6행 헤더·병합 팀 칸·0팀·인터미션·6칸·뒤섞인 순서를 읽는다", () => {
    const rows: CueSheetCell[][] = [
      [],
      [],
      [],
      [],
      [],
      header,
      [0, null, "0팀\n예시", "잘못된 예시도 무시"],
      [0, null, null, "가수 - 예시"],
      [3, null, "1팀\n  밴드   이름 ", "가수 - 셋째"],
      [1, null, null, "Sik-k, X - 첫째"],
      [2, null, null, "가수  - 둘째"],
      ["인터미션", null, null, "읽으면 안 됨"],
      [4, null, "2팀\r\n미작성", null],
      [5],
      [6],
      [7],
      [8],
      [9],
    ];
    const result = parseCueSheet([
      { sheet: "수요일", data: rows },
      { sheet: "목요일", data: [header, [1, null, "1팀\n다음 팀", "가수 - 곡"]] },
    ]);
    expect(result.errors).toEqual([]);
    expect(result.days.map((day) => day.sheetName)).toEqual(["수요일", "목요일"]);
    expect(result.days[0].teams.map((team) => [team.label, team.teamName, team.slotCount])).toEqual([
      ["1팀", "밴드 이름", 3],
      ["2팀", "미작성", 6],
    ]);
    expect(result.days[0].teams[0].songs).toEqual([
      { singer: "Sik-k, X", title: "첫째", cell: "D10", raw: null },
      { singer: "가수", title: "둘째", cell: "D11", raw: null },
      { singer: "가수", title: "셋째", cell: "D9", raw: null },
    ]);
    expect(result.days[0].teams[1].songs).toEqual([]);
    expect(result.days[0].teams[1].cell).toBe("C13");
  });
  it("열 순서와 헤더 위치를 고정하지 않고 첫 헤더·첫 일치 열을 쓴다", () => {
    const result = parse([["안내"], [" 곡명 ", " 팀명 ", " 순서 ", "순서"], ["가수 - 곡", "1팀\n팀", "01", 99]]);
    expect(result.errors).toEqual([]);
    expect(result.days[0].teams[0]).toMatchObject({
      teamName: "팀",
      slotCount: 1,
      cell: "B3",
      songs: [{ singer: "가수", title: "곡", cell: "A3" }],
    });
  });
  it("첫 구분자만 나누고 양쪽의 줄바꿈·연속 공백을 축약한다", () => {
    const result = parse([header, [1, null, "1팀\n팀\n읽지 않을 줄", "  Sik-k,  X\n -  제목  - 부제\n  끝 "]]);
    expect(result.errors).toEqual([]);
    expect(result.days[0].teams[0].songs[0]).toEqual({ singer: "Sik-k, X", title: "제목 - 부제 끝", cell: "D2", raw: null });
  });
  it("0 팀 예시는 무시하고 이름 없는 팀은 보존하며 인터미션에서 구간을 닫는다", () => {
    const result = parse([
      header,
      [false, null, "0 팀\n예시", "잘못된 곡"],
      ["x", null, null, "곡"],
      [1, null, "팀명만", "가수 - 무시"],
      [2, null, null, "무시"],
      ["인터미션"],
      [3, null, "1팀\n정상", null],
      [" 인터미션 휴식 "],
      [4, null, null, "가수 - 곡"],
    ]);
    expect(result.errors).toEqual([{ sheetName: "1일차", cell: "A9", message: "팀 칸이 없는 곡 행입니다." }]);
    expect(result.days[0].teams.map((team) => team.teamName)).toEqual(["", "정상"]);
    expect(result.days[0].teams[0]).toMatchObject({ label: "팀명만", slotCount: 2, cell: "C4" });
  });
  it.each([
    [[], null, "헤더(순서·팀명·곡명)를 찾지 못했습니다."],
    [[header, [1, null, null, "가수 - 곡"]], "A2", "팀 칸이 없는 곡 행입니다."],
    [[header, [null, null, "1팀\n팀", "가수 - 곡"]], "A2", "순서 값이 비어 있습니다."],
    [[header, ["x", null, "1팀\n팀", null]], "A2", "순서 값이 숫자가 아닙니다."],
  ] as Array<[CueSheetCell[][], string | null, string]>)("오류에 시트·칸·메시지를 포함한다", (rows, cell, message) => {
    expect(parse(rows).errors).toContainEqual({ sheetName: "1일차", cell, message });
  });
  it.each([false, true, new Date(0), Number.NaN, Infinity, "-1", "1.2"])("숫자가 아닌 순서 %s를 거부한다", (value) => {
    expect(parse([header, [value, null, "1팀\n팀"]]).errors).toContainEqual({
      sheetName: "1일차",
      cell: "A2",
      message: "순서 값이 숫자가 아닙니다.",
    });
  });
  it("중복 순서는 시트 전체에서 두 번째 칸에 오류, 같은 값의 곡은 행 순서다", () => {
    const result = parse([header, [1, null, "1팀\n첫 팀", "가수 - 첫째"], [1, null, null, "가수 - 둘째"], [1, null, "2팀\n다음 팀", null]]);
    expect(result.errors.map((error) => error.cell)).toEqual(["A3", "A4"]);
    expect(result.errors.every((error) => error.message === "순서 값이 중복되었습니다.")).toBe(true);
    expect(result.days[0].teams[0].songs.map((song) => song.title)).toEqual(["첫째", "둘째"]);
  });
  it("팀명·곡 중복은 서버가 판단하게 하고 숫자가 아닌 팀·곡 칸은 읽지 않는다", () => {
    const result = parse([
      header,
      [1, null, "1팀\n팀", "가수 - 곡"],
      [2, null, null, "가수 - 곡"],
      [3, null, "2팀\n팀", 42],
      [4, null, true, new Date(0)],
    ]);
    expect(result.errors).toEqual([]);
    expect(result.days[0].teams[1]).toMatchObject({ slotCount: 2, songs: [] });
  });
  it("시트 상한만 구조 오류로 보고 팀·곡 칸 초과는 편집하도록 보존한다", () => {
    const sheets = Array.from({ length: TEAM_SETUP_LIMITS.maxDays + 1 }, (_, i) => ({
      sheet: `시트${i + 1}`,
      data: [header, [1, null, "1팀\n팀"]] as CueSheetCell[][],
    }));
    expect(parseCueSheet(sheets).errors).toContainEqual({ sheetName: "시트8", cell: null, message: "일차는 7개까지 올릴 수 있습니다." });
    const teams: CueSheetCell[][] = [header, ...Array.from({ length: 31 }, (_, i) => [i + 1, null, `${i + 1}팀\n팀${i + 1}`])];
    expect(parse(teams).errors).toEqual([]);
    expect(parse(teams).days[0].teams).toHaveLength(31);
    const slots: CueSheetCell[][] = [header, ...Array.from({ length: 13 }, (_, i) => [i + 1, null, i === 0 ? "1팀\n팀" : null])];
    expect(parse(slots).errors).toEqual([]);
    expect(parse(slots).days[0].teams[0].slotCount).toBe(13);
  });
  it.each([" 기린- 쏜애플 ", " - 제목", "가수 - "])("잘못된 곡명 %s는 원문과 빈 입력값으로 남긴다", (raw) => {
    const result = parse([header, [1, null, "1팀", raw]]);
    expect(result.errors).toEqual([]);
    expect(result.days[0].teams[0]).toEqual({
      label: "1팀",
      teamName: "",
      cell: "C2",
      slotCount: 1,
      songs: [{ singer: "", title: "", raw: raw.trim(), cell: "D2" }],
    });
  });
  it("헤더만 있거나 예시 팀만 있는 시트는 빈 팀 목록을 반환한다", () => {
    expect(parse([header])).toEqual({ days: [{ sheetName: "1일차", teams: [] }], errors: [] });
    expect(parse([header, [0, null, "0팀\n예시", "곡"]]).errors).toEqual([]);
  });
  it("빈 문자열과 짧은 행은 null로 보고 미작성 슬롯은 유지한다", () => {
    expect(parse([header, [1, null, "1팀\n팀", "  "], [2], [], [null, null, null, " "]]).days[0].teams[0]).toMatchObject({
      slotCount: 2,
      songs: [],
    });
  });
  it("셀 주소는 0 기준 행·열을 엑셀 주소로 바꾼다", () => {
    expect(toCellAddress(11, 3)).toBe("D12");
    expect(toCellAddress(0, 26)).toBe("AA1");
    expect(toCellAddress(9, 701)).toBe("ZZ10");
  });
});

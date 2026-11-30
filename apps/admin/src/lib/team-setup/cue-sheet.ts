import { TEAM_SETUP_LIMITS } from "./limits";

export type CueSheetCell = string | number | boolean | Date | null;
export interface CueSheetInput {
  sheet: string;
  data: CueSheetCell[][];
}
export interface ParsedSong {
  singer: string;
  title: string;
  cell: string;
}
export interface ParsedTeam {
  label: string;
  teamName: string;
  slotCount: number;
  songs: ParsedSong[];
  cell: string;
}
export interface ParsedDay {
  sheetName: string;
  teams: ParsedTeam[];
}
export interface CueSheetError {
  sheetName: string;
  cell: string | null;
  message: string;
}
export interface CueSheetParseResult {
  days: ParsedDay[];
  errors: CueSheetError[];
}

export function toCellAddress(rowIndex: number, columnIndex: number): string {
  let column = "";
  for (let n = columnIndex + 1; n > 0; n = Math.floor((n - 1) / 26)) column = String.fromCharCode(65 + ((n - 1) % 26)) + column;
  return `${column}${rowIndex + 1}`;
}

function text(value: CueSheetCell | undefined): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}
function readCell(value: CueSheetCell | undefined): CueSheetCell {
  return typeof value === "string" ? text(value) : (value ?? null);
}
function readOrder(value: CueSheetCell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
}
const compact = (value: string) => value.trim().replace(/\s+/g, " ");

export function parseCueSheet(sheets: CueSheetInput[]): CueSheetParseResult {
  const result: CueSheetParseResult = { days: [], errors: [] };
  if (sheets.length > TEAM_SETUP_LIMITS.maxDays)
    result.errors.push({
      sheetName: sheets[TEAM_SETUP_LIMITS.maxDays].sheet,
      cell: null,
      message: `일차는 ${TEAM_SETUP_LIMITS.maxDays}개까지 올릴 수 있습니다.`,
    });
  for (const sheet of sheets) {
    const day: ParsedDay = { sheetName: sheet.sheet, teams: [] };
    result.days.push(day);
    const error = (cell: string | null, message: string) => result.errors.push({ sheetName: sheet.sheet, cell, message });
    let header: { row: number; order: number; team: number; song: number } | null = null;
    for (const [rowIndex, row] of sheet.data.entries()) {
      const order = row.findIndex((cell) => text(cell) === "순서");
      const team = row.findIndex((cell) => text(cell) === "팀명");
      const song = row.findIndex((cell) => text(cell)?.startsWith("곡명"));
      if (order >= 0 && team >= 0 && song >= 0) {
        header = { row: rowIndex, order, team, song };
        break;
      }
    }
    if (!header) {
      error(null, "헤더(순서·팀명·곡명)를 찾지 못했습니다.");
      continue;
    }

    type Slot = { order: number; song: ParsedSong | null };
    type Section = { team: ParsedTeam; slots: Slot[] };
    const sections: Section[] = [];
    // 예시와 잘못된 팀 구간은 다음 팀 또는 인터미션 전까지 통째로 건너뛴다.
    let section: Section | "ignored" | null = null;
    const seenOrders = new Set<number>();
    for (let r = header.row + 1; r < sheet.data.length; r++) {
      const row = sheet.data[r];
      const teamText = text(row[header.team]);
      const songText = text(row[header.song]);
      const orderCell = readCell(row[header.order]);
      const orderAddress = toCellAddress(r, header.order);
      const songAddress = toCellAddress(r, header.song);
      if (teamText !== null) {
        const lines = teamText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        if (/^0\s*팀/.test(lines[0])) section = "ignored";
        else if (lines.length < 2) {
          error(toCellAddress(r, header.team), "팀 칸은 'N팀' 다음 줄에 팀 이름을 적어 주세요.");
          section = "ignored";
        } else {
          const team: ParsedTeam = {
            label: lines[0],
            teamName: compact(lines[1]),
            slotCount: 0,
            songs: [],
            cell: toCellAddress(r, header.team),
          };
          section = { team, slots: [] };
          sections.push(section);
          day.teams.push(team);
          if (day.teams.length === TEAM_SETUP_LIMITS.maxTeamsPerDay + 1)
            error(team.cell, `일차별 팀은 ${TEAM_SETUP_LIMITS.maxTeamsPerDay}개까지 입력할 수 있습니다.`);
        }
      }
      if (typeof orderCell === "string" && orderCell.includes("인터미션")) {
        section = null;
        continue;
      }
      if (section === "ignored") continue;
      const order = readOrder(orderCell);
      if (order !== null) {
        if (!section) {
          error(orderAddress, "팀 칸이 없는 곡 행입니다.");
          continue;
        }
        if (seenOrders.has(order)) error(orderAddress, "순서 값이 중복되었습니다.");
        seenOrders.add(order);
        section.team.slotCount++;
        if (section.team.slotCount === TEAM_SETUP_LIMITS.maxSlots + 1)
          error(section.team.cell, `팀의 곡 칸은 ${TEAM_SETUP_LIMITS.maxSlots}개까지 입력할 수 있습니다.`);
        let song: ParsedSong | null = null;
        if (songText !== null) {
          const separator = songText.indexOf(" - ");
          const singer = separator >= 0 ? compact(songText.slice(0, separator)) : "";
          const title = separator >= 0 ? compact(songText.slice(separator + 3)) : "";
          if (!singer || !title) error(songAddress, "곡명은 '음악가 - 곡 이름' 형식으로 적어 주세요.");
          else song = { singer, title, cell: songAddress };
        }
        section.slots.push({ order, song });
      } else if (orderCell === null) {
        if (section && songText !== null) error(orderAddress, "순서 값이 비어 있습니다.");
      } else error(orderAddress, "순서 값이 숫자가 아닙니다.");
    }
    for (const section of sections)
      section.team.songs = section.slots.sort((a, b) => a.order - b.order).flatMap((slot) => (slot.song ? [slot.song] : []));
    if (day.teams.length === 0) error(null, "팀이 없습니다.");
  }
  return result;
}

/** 유한한 숫자만 순서 키로 인정한다. 문자열 숫자는 변환하지 않는다. */
export function readOrder(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export interface TeamOrderKey {
  day: number | null;
  performanceOrder: number | null;
  id: number | null;
}

export interface SongOrderKey {
  songOrder: number | null;
  id: number | null;
}

// 비어 있는 키는 뒤로 보내고, 둘 다 비어 있으면 다음 키로 비교한다.
function compareNullableOrder(a: number | null, b: number | null): number {
  if (a === null) return b === null ? 0 : 1;
  if (b === null) return -1;
  return a - b;
}

export function compareTeamOrder(a: TeamOrderKey, b: TeamOrderKey): number {
  return (
    compareNullableOrder(a.day, b.day) ||
    compareNullableOrder(a.performanceOrder, b.performanceOrder) ||
    compareNullableOrder(a.id, b.id)
  );
}

export function compareSongOrder(a: SongOrderKey, b: SongOrderKey): number {
  return (
    compareNullableOrder(a.songOrder, b.songOrder) ||
    compareNullableOrder(a.id, b.id)
  );
}

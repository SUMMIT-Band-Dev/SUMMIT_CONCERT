// 앨범 커버 자동 채우기의 화면 쪽 순수 로직(요청 나누기·진행 큐·결과 집계·안내 문구).
// 컴포넌트 렌더 테스트 환경이 없어 판단은 전부 여기에 두고 테스트한다.
import type { AutoFillItem } from "@/lib/api/songs";

/** 한 번의 요청에 보내는 곡 수. 서버 상한(10)보다 작게 나눠 진행 상황을 자주 보여 준다 */
export const AUTO_FILL_CHUNK_SIZE = 5;

/** 서버가 알려 준 시간에 더하는 여유(초). 상한 창이 막 풀리는 경계에서 또 걸리지 않게 한다 */
export const AUTO_FILL_WAIT_MARGIN_SECONDS = 2;

/** 큐 앞에서 한 번에 보낼 곡 id를 꺼낸다(큐는 바꾸지 않는다) */
export function takeNextChunk(queue: readonly string[], size: number = AUTO_FILL_CHUNK_SIZE): string[] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("나누는 크기는 1 이상의 정수여야 합니다.");
  return queue.slice(0, size);
}

/** 서버가 처리해서 돌려준 곡을 큐에서 뺀다. 처리되지 않은 곡은 큐에 남아 이어서 다시 보낸다 */
export function removeProcessed(queue: readonly string[], items: readonly AutoFillItem[]): string[] {
  const done = new Set(items.map((item) => item.songId));
  return queue.filter((id) => !done.has(id));
}

/** 호출 상한에 걸렸을 때 기다릴 시간(초). 서버가 값을 주지 않으면 1분 */
export function waitSeconds(retryAfterSeconds: number | null): number {
  const base = retryAfterSeconds !== null && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? Math.ceil(retryAfterSeconds) : 60;
  return base + AUTO_FILL_WAIT_MARGIN_SECONDS;
}

export interface AutoFillTally {
  /** 곡 제목·가수가 맞는 커버로 채운 것 */
  filled: number;
  /** 채웠지만 곡과 맞는지 확신할 수 없어 사람이 확인해야 하는 것 */
  needsCheck: number;
  /** 이미 커버가 있거나 곡이 없어 건너뛴 것 */
  skipped: number;
  noResult: number;
  failed: number;
}

export function tallyAutoFill(items: readonly AutoFillItem[]): AutoFillTally {
  const tally: AutoFillTally = { filled: 0, needsCheck: 0, skipped: 0, noResult: 0, failed: 0 };
  for (const item of items) {
    if (item.status === "filled") {
      if (item.matched) tally.filled += 1;
      else tally.needsCheck += 1;
    } else if (item.status === "skipped") tally.skipped += 1;
    else if (item.status === "no_result") tally.noResult += 1;
    else tally.failed += 1;
  }
  return tally;
}

/** 결과 목록에서 사람이 먼저 봐야 하는 순서(확인 필요 → 실패·결과 없음 → 채움 → 건너뜀)의 우선순위 */
export function resultRank(item: AutoFillItem): number {
  if (item.status === "filled") return item.matched ? 2 : 0;
  if (item.status === "error" || item.status === "no_result") return 1;
  return 3;
}

/** 매칭된 트랙 한 줄 설명: `트랙 — 가수 · 앨범`. 비어 있는 부분은 뺀다 */
export function describeMatch(item: Pick<AutoFillItem, "trackName" | "artistName" | "collectionName">): string {
  const head = [item.trackName, item.artistName].filter((part): part is string => Boolean(part)).join(" — ");
  return [head, item.collectionName].filter(Boolean).join(" · ");
}
